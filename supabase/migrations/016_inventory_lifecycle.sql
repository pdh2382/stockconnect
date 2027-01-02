begin;

-- Direct use of the legacy delete endpoint bypasses the revision check.
revoke all on function public.delete_inventory(uuid) from public,anon,authenticated;

create function sc_market.archive_guard() returns trigger
language plpgsql set search_path='' as $$
begin
 if old.archived_at is not null and new.archived_at is not null then
   raise exception '보관된 재고를 복원한 뒤 수정하세요.';
 end if;
 return new;
end $$;
create trigger archive_guard before update on public.inventories
 for each row execute function sc_market.archive_guard();

create function sc_market.stock_state(stock_id uuid) returns jsonb
language sql stable set search_path=pg_catalog,sc_market,pg_temp set timezone='Asia/Seoul' as $$
 select jsonb_build_object(
   'history',exists(select from deals where stock=stock_id or received_stock=stock_id)
      or exists(select from offers where stock=stock_id),
   'busy',exists(select from deals where stock=stock_id and status in ('waiting','approved'))
      or exists(select from offers o join needs n on n.id=o.need where o.stock=stock_id
         and o.status='waiting' and not n.closed and n.deadline>=current_date and o.delivery>=current_date)
      or exists(select from public.inventories dest join public.inventories src on src.part_id=dest.part_id
        join deals d on d.stock=src.id and d.buyer=dest.company_id
        where dest.id=stock_id and d.kind='buy' and d.status='approved')
 )
$$;
revoke all on function sc_market.stock_state(uuid) from public,anon,authenticated;

create function public.inventory_status() returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_object_agg(i.id,sc_market.stock_state(i.id)),'{}'::jsonb)
 from public.inventories i join public.company_members m on m.company_id=i.company_id
 where m.user_id=auth.uid() and m.role in ('owner','admin')
$$;

create function public.manage_inventory(p_inventory_id uuid,p_revision uuid,p_action text)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  item public.inventories;
  flags jsonb;
begin
  select i.* into item from public.inventories i join public.company_members m on m.company_id=i.company_id
    where i.id=p_inventory_id and i.revision=p_revision and m.user_id=auth.uid()
      and m.role in ('owner','admin') for update of i;
  if not found then raise exception '재고가 변경되었거나 관리 권한이 없습니다. 목록을 새로고침하세요.'; end if;
  if p_action='restore' and item.archived_at is not null then
    update public.inventories set archived_at=null where id=item.id;
    return item.id;
  end if;
  flags:=sc_market.stock_state(item.id);
  if (flags->>'busy')::boolean then
    raise exception '진행 중인 거래, 입고, 대여 또는 유효한 제안이 있습니다.';
  end if;
  if p_action='archive' and item.archived_at is null then
    update public.inventories set archived_at=now(),available_quantity=0,is_for_sale=false,is_for_rent=false
      where id=item.id;
  elsif p_action='delete' then
    if item.quantity<>0 then raise exception '전체 보유 수량이 0개인 재고만 삭제할 수 있습니다.'; end if;
    if (flags->>'history')::boolean then raise exception '거래 또는 제안 이력이 있는 재고는 보관해 주세요.'; end if;
    delete from public.inventories where id=item.id;
  else
    raise exception '재고 상태와 요청을 확인하세요.';
  end if;
  return item.id;
end $$;

revoke all on function public.inventory_status(),public.manage_inventory(uuid,uuid,text) from public,anon;
grant execute on function public.inventory_status(),public.manage_inventory(uuid,uuid,text) to authenticated;
commit;
