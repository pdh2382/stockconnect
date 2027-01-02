begin;

-- RLS still applies to this bounded catalog query.
create function public.search_catalog(p_query text, p_category text, p_offset integer)
returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(x),'[]'::jsonb) from (
   select id,name,manufacturer,part_number,category,specifications,description
   from public.parts
   where strpos(lower(concat_ws(' ',name,part_number,manufacturer)),lower(trim(p_query)))>0
     and strpos(lower(category),lower(trim(p_category)))>0
   order by created_at desc,id limit 9 offset greatest(0,p_offset)
 ) x
$$;
revoke all on function public.search_catalog(text,text,integer) from public,anon;
grant execute on function public.search_catalog(text,text,integer) to authenticated;

-- Personal annotations never change the shared identifier or public specification.
alter table public.inventories add column private_specs jsonb
  check (jsonb_typeof(private_specs)='object');

create function public.save_inventory(p_data jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare
  inv uuid := (p_data->>'id')::uuid;
  selected uuid := (p_data->>'part_id')::uuid;
  qty int := (p_data->>'quantity')::int;
  avail int := (p_data->>'available')::int;
  sale boolean := (p_data->>'sale')::boolean;
  rent boolean := (p_data->>'rent')::boolean;
  price int := (p_data->>'price')::int;
  daily int := (p_data->>'daily')::int;
  part public.parts;
begin
  if inv is not null then
    perform public.update_inventory_checked(inv,(p_data->>'revision')::uuid,qty,avail,sale,rent,price,daily);
  else
    if selected is not null then
      select * into strict part from public.parts where id=selected;
    else
      part.name:=p_data->>'name';
      part.part_number:=trim(p_data->>'code');
      part.manufacturer:=trim(p_data->>'maker');
      part.category:=p_data->>'category';
      part.specifications:=p_data->'specs';
      part.description:=p_data->>'description';
      if exists(select from public.parts p where p.part_number=part.part_number and p.manufacturer=part.manufacturer) then
        raise exception '같은 제조사와 품번이 이미 있습니다. 공통 부품을 선택해 규격을 확인하세요.';
      end if;
    end if;
    inv:=public.register_inventory(part.name,part.part_number,part.manufacturer,part.category,
      qty,avail,sale,rent,price,daily,part.specifications,part.description);
    if not exists(select from public.inventories i join public.parts p on p.id=i.part_id
        where i.id=inv and (selected is null or i.part_id=selected)
        and p.specifications=part.specifications and p.name=trim(part.name) and p.category=trim(part.category)) then
      raise exception '등록된 부품과 규격이 다릅니다. 카탈로그를 다시 확인하세요.';
    end if;
  end if;
  if p_data ? 'notes' then
    update public.inventories set private_specs=p_data->'notes' where id=inv;
  end if;
  return inv;
end $$;
revoke all on function public.save_inventory(jsonb) from public,anon;
grant execute on function public.save_inventory(jsonb) to authenticated;

create function public.price_reference(p_part uuid) returns jsonb
language plpgsql security definer stable set search_path='' as $$
declare me uuid; result jsonb;
begin
  select company_id into strict me from public.company_members where user_id=auth.uid();
  select jsonb_build_object(
    'sale',jsonb_build_object('min',min(sale),'max',max(sale),'count',count(sale)),
    'rent',jsonb_build_object('min',min(rent),'max',max(rent),'count',count(rent))
  ) into result from (
    select case when is_for_sale and sale_price>0 then sale_price end sale,
           case when is_for_rent and rental_price>0 then rental_price end rent
    from public.inventories
    where part_id=p_part and company_id<>me and archived_at is null and available_quantity>0
  ) prices;
  return result;
end $$;
revoke all on function public.price_reference(uuid) from public,anon;
grant execute on function public.price_reference(uuid) to authenticated;

commit;
