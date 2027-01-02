begin;
alter table public.inventories add column deleted_at timestamptz,
 add constraint deleted_stock_empty check (deleted_at is null or
   (archived_at is null and quantity=0 and available_quantity=0 and not is_for_sale and not is_for_rent));

-- Archived stock still reserves its identity. Historical rows keep every FK.
create unique index inventories_live_company_part on public.inventories(company_id,part_id)
 where deleted_at is null;
alter table public.inventories drop constraint inventories_company_id_part_id_key;

create or replace function sc_market.archive_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.deleted_at is not null then raise exception '삭제된 재고는 변경할 수 없습니다.'; end if;
 if old.archived_at is not null and new.archived_at is not null then
   raise exception '보관된 재고를 복원한 뒤 수정하세요.';
 end if;
 return new;
end $$;

-- Preserve the deployed transaction body and grants. Fail on unsupported source drift.
do $patch$
declare
 f regprocedure;
 body text;
 patch record;
begin
 for patch in select * from (values
 ('public.register_inventory(text,text,text,text,int,int,bool,bool,int,int,jsonb,text)',
  'AND part_id = v_part_id','AND part_id = v_part_id AND deleted_at is null'),
 ('public.market(text,jsonb)','on conflict (company_id,part_id) do update',
  'on conflict (company_id,part_id) where deleted_at is null do update'),
 ('public.market(text,jsonb)','where i.archived_at is null and i.company_id',
  'where i.deleted_at is null and i.archived_at is null and i.company_id'),
 ('public.market(text,jsonb)','if s.archived_at is not null or q>',
  'if s.deleted_at is not null or s.archived_at is not null or q>')
 ) as changes(signature,needle,replacement)
 loop
   f:=patch.signature::regprocedure;
   body:=pg_get_functiondef(f);
   if cardinality(string_to_array(body,patch.needle))<>2 then
     raise exception 'Unexpected function definition %', f;
   end if;
   execute replace(body,patch.needle,patch.replacement);
 end loop;
end $patch$;

create or replace function sc_market.stock_state(stock_id uuid) returns jsonb
language sql stable set search_path=pg_catalog,sc_market,pg_temp set timezone='Asia/Seoul' as $$
 select jsonb_build_object(
   'history',exists(select from deals where stock=stock_id or received_stock=stock_id)
      or exists(select from offers where stock=stock_id),
   'busy',reason is not null,'reason',reason
 ) from (select case
   when exists(select from deals where stock=stock_id and status='approved' and kind='rent')
     then '진행 중인 대여의 반납을 먼저 확인하세요.'
   when exists(select from deals where stock=stock_id and status in ('waiting','approved'))
     then '진행 중인 거래 요청 또는 인수가 있습니다.'
   when exists(select from offers o join needs n on n.id=o.need where o.stock=stock_id
         and o.status='waiting' and not n.closed and n.deadline>=current_date and o.delivery>=current_date)
     then '유효한 공급 제안이 있습니다.'
   when exists(select from public.inventories dest join public.inventories src on src.part_id=dest.part_id
        join deals d on d.stock=src.id and d.buyer=dest.company_id
        where dest.id=stock_id and d.kind='buy' and d.status='approved')
     then '진행 중인 구매 입고가 있습니다.'
 end reason) blockers
$$;
revoke all on function sc_market.stock_state(uuid) from public,anon,authenticated;

create or replace function public.inventory_status() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(i.id,sc_market.stock_state(i.id)),'{}'::jsonb)
 from public.inventories i join public.company_members m on m.company_id=i.company_id
 where i.deleted_at is null and m.user_id=auth.uid() and m.role in ('owner','admin')
$$;

create or replace function public.manage_inventory(p_inventory_id uuid,p_revision uuid,p_action text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  item public.inventories;
  flags jsonb;
begin
  select i.* into item from public.inventories i join public.company_members m on m.company_id=i.company_id
    where i.deleted_at is null and i.id=p_inventory_id and i.revision=p_revision and m.user_id=auth.uid()
      and m.role in ('owner','admin') for update of i;
  if not found then raise exception '재고가 변경되었거나 관리 권한이 없습니다. 목록을 새로고침하세요.'; end if;
  if p_action='restore' and item.archived_at is not null then
    update public.inventories set archived_at=null where id=item.id;
    return item.id;
  end if;
  flags:=sc_market.stock_state(item.id);
  if (flags->>'busy')::boolean then
    raise exception '%',flags->>'reason';
  end if;
  if p_action='archive' and item.archived_at is null then
    update public.inventories set archived_at=now(),available_quantity=0,is_for_sale=false,is_for_rent=false
      where id=item.id;
  elsif p_action='delete' then
    if item.quantity<>0 then raise exception '전체 보유 수량이 0개인 재고만 삭제할 수 있습니다.'; end if;
    if (flags->>'history')::boolean then
      update public.inventories set deleted_at=now(),archived_at=null,is_for_sale=false,is_for_rent=false
        where id=item.id;
    else
      delete from public.inventories where id=item.id;
    end if;
  else
    raise exception '재고 상태와 요청을 확인하세요.';
  end if;
  return item.id;
end $$;

commit;
