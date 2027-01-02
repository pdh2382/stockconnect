begin;

-- A receipt belongs to the original deal. Historical completions stay unposted.
alter table sc_market.deals
  add column received_at timestamptz,
  add column received_stock uuid references public.inventories(id),
  add constraint receipt_pair check (
    (received_at is null and received_stock is null) or
    (received_at is not null and received_stock is not null and kind='buy' and status='done')
  );
create index deals_receipt on sc_market.deals(received_stock) where received_stock is not null;
alter table public.inventories add column archived_at timestamptz,
  add constraint archived_is_private check (
    archived_at is null or (available_quantity=0 and not is_for_sale and not is_for_rent)
  );
alter table sc_market.needs add column part_id uuid references public.parts,
  add column requested_specs text check(length(requested_specs)<=1500);

create or replace function public.market(action text, payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=pg_catalog,sc_market,pg_temp set timezone='Asia/Seoul' as $$
declare
 me uuid; manager boolean; target uuid:=(payload->>'id')::uuid;
 q int:=(payload->>'qty')::int; k text:=payload->>'kind'; msg text:=nullif(trim(payload->>'note'),'');
 a date:=(payload->>'starts')::date; b date:=(payload->>'ends')::date;
 due date:=(payload->>'deadline')::date; ship date:=(payload->>'delivery')::date;
 cost int:=(payload->>'price')::int; sid uuid:=(payload->>'stock')::uuid;
 receipt uuid; catalog public.parts;
 s public.inventories; d deals; n needs; o offers; result jsonb;
begin
 if auth.uid() is null then raise exception '로그인이 필요합니다.'; end if;
 select company_id,role in ('owner','admin') into strict me,manager from public.company_members where user_id=auth.uid();
 if action='search' then
  select jsonb_agg(x) into result from (
   select i.id,i.part_id,p.name,p.part_number,p.manufacturer,p.category,c.name supplier,c.region,i.available_quantity qty,
    case when i.is_for_sale then i.sale_price end sale,case when i.is_for_rent then i.rental_price end rent
   from public.inventories i join public.parts p on p.id=i.part_id join public.companies c on c.id=i.company_id
   where i.archived_at is null and i.company_id<>me and i.available_quantity>0 and (i.is_for_sale or i.is_for_rent)
    and (target is null or i.id=target)
    and (k is distinct from 'buy' or i.is_for_sale) and (k is distinct from 'rent' or i.is_for_rent)
    and strpos(lower(concat_ws(' ',p.name,p.part_number,p.manufacturer,p.category)),lower(coalesce(payload->>'q','')))>0
    and strpos(lower(p.category),lower(coalesce(payload->>'category','')))>0
    and strpos(c.region,coalesce(payload->>'region',''))>0
   order by p.name,c.name,i.id limit 100) x;
 elsif action='transactions' then
  select jsonb_agg(x) into result from (
   select t.id,t.kind,t.status,t.qty,t.price,t.starts,t.ends,t.created,t.need,t.note,t.received_at,
     i.part_id,t.buyer=me outgoing,p.name,p.part_number,c.name partner,manager can_manage
   from deals t join public.inventories i on i.id=t.stock join public.parts p on p.id=i.part_id
   join public.companies c on c.id=case when t.buyer=me then i.company_id else t.buyer end
   where me in (i.company_id,t.buyer) order by t.created desc) x;
 elsif action='requests' then
  select jsonb_agg(x) into result from (
   select r.*,cp.specifications catalog_specs,c.name company,r.buyer=me mine,manager can_manage,r.deadline-current_date days,
    (select jsonb_agg(jsonb_build_object('id',f.id,'qty',f.qty,'price',f.price,'delivery',f.delivery,'ends',f.until_date,'note',f.note,
      'status',f.status,'part_id',i.part_id,'supplier',v.name,'name',p.name,'code',p.part_number,'maker',p.manufacturer) order by f.price)
     from offers f join public.inventories i on i.id=f.stock join public.parts p on p.id=i.part_id
     join public.companies v on v.id=i.company_id where f.need=r.id and me in (r.buyer,i.company_id)) proposals
   from needs r left join public.parts cp on cp.id=r.part_id join public.companies c on c.id=r.buyer
   order by (r.closed or r.deadline<current_date),r.deadline,r.created desc) x;
 else
  if not manager then raise exception '기업 소유자 또는 관리자만 거래할 수 있습니다.'; end if;
  if action in ('request','offer','order') and (msg is null or coalesce(q,0)<1 or length(msg)>1500) then
   raise exception '수량과 메시지를 확인해 주세요.';
  end if;
  if action='receive' then
   -- Lock the deal before the atomic upsert. Both ordinary and urgent purchases use this path.
   select * into d from deals where id=target and buyer=me and kind='buy' for update;
   if not found or d.status<>'approved' or d.received_at is not null then
     raise exception '인수 대기 중인 자사 구매 거래만 입고할 수 있습니다.';
   end if;
   select * into strict s from public.inventories where id=d.stock;
   if s.company_id=me then raise exception '공급 기업을 확인하세요.'; end if;
   insert into public.inventories as dest(company_id,part_id,quantity,available_quantity,is_for_sale,is_for_rent)
     values(me,s.part_id,d.qty,0,false,false)
     on conflict (company_id,part_id) do update set quantity=dest.quantity+excluded.quantity
       where dest.archived_at is null
     returning id into receipt;
   if receipt is null then raise exception '보관함에서 같은 부품을 복원한 뒤 다시 인수하세요.'; end if;
   update deals set status='done',received_at=now(),received_stock=receipt where id=d.id;
   return 'true';
  elsif action='request' then
   if nullif(payload->>'part_id','') is not null then
     select * into strict catalog from public.parts where id=(payload->>'part_id')::uuid;
     payload:=payload || jsonb_build_object('part',catalog.name,'code',catalog.part_number,'maker',catalog.manufacturer);
   end if;
   if due is null or not isfinite(due) or due<current_date or exists(
    select from unnest(array['title','part','code','maker','region']) field where coalesce(length(trim(payload->>field)),0) not between 1 and 150
   ) then raise exception '필수 항목과 필요 기한을 확인해 주세요.'; end if;
   insert into needs(buyer,title,part,code,maker,qty,kind,deadline,region,note,part_id,requested_specs)
   values(me,payload->>'title',payload->>'part',payload->>'code',payload->>'maker',q,k,due,payload->>'region',msg,catalog.id,case when catalog.id is null then nullif(trim(payload->>'requested_specs'),'') end);
   return 'true';
  elsif action in ('offer','accept','decline') then
   select * into strict n from needs where id=target for update;
   if n.closed or n.deadline<current_date then raise exception '마감된 요청입니다.'; end if;
   k:=n.kind;
   if action='offer' then
    if me=n.buyer or ship is null or ship not between current_date and n.deadline or q>n.qty then
     raise exception '제안 수량과 공급 일정을 확인해 주세요.'; end if;
   else
    if me<>n.buyer then raise exception '요청 기업만 처리할 수 있습니다.'; end if;
    select * into strict o from offers where id=(payload->>'offer')::uuid and need=n.id and status='waiting' for update;
    if action='decline' then update offers set status='rejected' where id=o.id; return 'true'; end if;
    if o.delivery<current_date then raise exception '공급 예정일이 지났습니다.'; end if;
    sid:=o.stock; q:=o.qty; cost:=o.price; msg:=n.title||' · '||o.note;
    if k='rent' then a:=o.delivery; b:=o.until_date; end if;
    update needs set closed=true where id=n.id;
    update offers set status=case when id=o.id then 'accepted' else 'rejected' end where need=n.id and status='waiting';
   end if;
  elsif action in ('approve','reject','cancel','finish') then
   select * into strict d from deals where id=target for update;
   sid:=d.stock; k:=d.kind; q:=d.qty; cost:=d.price; a:=d.starts; b:=d.ends;
  elsif action is distinct from 'order' then raise exception '잘못된 요청입니다.';
  end if;
  select * into strict s from public.inventories where id=sid for update;
  if d.id is not null then
   if (action='cancel' and me<>d.buyer) or (action<>'cancel' and me<>s.company_id)
    or d.status<>(case when action='finish' then 'approved' else 'waiting' end) then
    raise exception '처리 권한이 없거나 이미 처리된 거래입니다.'; end if;
   if action='finish' then
    if k<>'rent' then raise exception '구매 기업이 인수 확인해야 합니다.'; end if;
    update deals set status='done' where id=d.id;
    if k='rent' then update public.inventories set available_quantity=available_quantity+q where id=sid; end if;
    return 'true';
   elsif action in ('reject','cancel') then
    update deals set status=case when action='reject' then 'rejected' else 'cancelled' end where id=d.id;
    return 'true';
   end if;
  elsif (action='offer') is distinct from (s.company_id=me) then raise exception '거래 대상 기업을 확인해 주세요.';
  end if;
  if s.archived_at is not null or q>s.available_quantity or not coalesce(case k when 'buy' then s.is_for_sale when 'rent' then s.is_for_rent end,false)
   then raise exception '현재 거래 가능한 수량 또는 조건이 변경되었습니다.'; end if;
  if cost is null or cost<1 then raise exception '가격을 확인해 주세요.'; end if;
  if action='offer' then
   if k='rent' and (b is null or not isfinite(b) or b<ship) then raise exception '대여 종료일을 확인해 주세요.'; end if;
   insert into offers(need,stock,qty,price,delivery,until_date,note) values(n.id,sid,q,cost,ship,case when k='rent' then b end,msg);
   return 'true';
  end if;
  if action='order' and cost is distinct from (case k when 'buy' then s.sale_price else s.rental_price end)
   then raise exception '단가가 변경되었습니다. 새로고침 후 다시 요청해 주세요.'; end if;
  if k='buy' then a:=null; b:=null;
  elsif a is null or b is null or not isfinite(a) or not isfinite(b) or a<current_date or b<a then
   raise exception '대여 기간을 확인해 주세요.'; end if;
  if action in ('order','accept') then
   insert into deals(buyer,stock,kind,qty,price,starts,ends,note,need) values(me,sid,k,q,cost,a,b,msg,n.id) returning * into d;
  end if;
  if action in ('approve','accept') then
   update public.inventories set available_quantity=available_quantity-q,quantity=quantity-case when k='buy' then q else 0 end where id=sid;
   update deals set status='approved' where id=d.id;
  end if;
  return 'true';
 end if;
 return coalesce(result,'[]');
end $$;
revoke all on function public.market(text,jsonb) from public,anon,authenticated;
grant execute on function public.market(text,jsonb) to authenticated;

commit;
