-- Fictional contest fixtures. Run as project owner. Never overwrite existing rows.
do $$
declare
 names text[]:=array['해솔정밀','온결모션','다온자동화','새빛기전','이음산업','한울로봇'];
 regions text[]:=array['경기','경남','부산','충남','대구','인천'];
 categories text[]:=array['베어링','산업용 센서','모터','감속기','유압 부품','공압 부품','PLC 및 제어 부품','산업용 밸브'];
 labels text[]:=array['깊은 홈 볼 베어링','근접 센서','서보 모터','유성 감속기','유압 펌프','에어 실린더','PLC 입력 모듈','솔레노이드 밸브',
 '테이퍼 롤러 베어링','광전 센서','기어드 모터','웜 감속기','유압 필터','에어 레귤레이터','릴레이 출력 모듈','체크 밸브',
 '앵귤러 베어링','압력 센서','스테핑 모터','직교 감속기','유압 실린더','진공 이젝터','인버터','비례 제어 밸브'];
 codes text[]:=array['6205-2RS','PR18-8','SV-750W','PL90-10','HP-32','AC-40','DI-16','VQ-52','30206','PE-12','GM-90','WG-50','HF-20','AR-30','DO-16','CV-15','7206','PS-10','ST-57','RG-30','HC-63','VE-10','INV-22','PV-25'];
 prices int[]:=array[12500,36000,460000,289000,385000,89000,154000,57000];
 p int; j int; base int; cid uuid; iid uuid; rid uuid;
begin
 perform pg_advisory_xact_lock(79206512);
 for i in 1..6 loop
  cid:=md5('sc-demo-company-'||i)::uuid;
  insert into public.companies(id,name,business_number,region,industry,description)
  values(cid,'[시연] '||names[i],'000099990'||i,regions[i],'산업설비','공모전용 가상 기업입니다.') on conflict(id) do nothing;
  if not exists(select from public.companies where id=cid and name='[시연] '||names[i] and business_number='000099990'||i) then raise exception 'demo conflict'; end if;
 end loop;
 for i in 1..24 loop
  insert into public.parts(id,name,part_number,manufacturer,category,description)
  values(md5('sc-demo-part-'||i)::uuid,labels[i],'DEMO-'||codes[i],'[시연] '||names[1+(i%6)],categories[1+(i-1)%8],'가상의 시연용 부품입니다.') on conflict(id) do nothing;
 end loop;
 for i in 1..42 loop
  p:=1+(i-1)%24; j:=1+((i-1)/7); base:=prices[1+(p-1)%8]+(i/8)*1000;
  insert into public.inventories(id,company_id,part_id,quantity,available_quantity,is_for_sale,is_for_rent,sale_price,rental_price)
  values(md5('sc-demo-stock-'||i)::uuid,md5('sc-demo-company-'||j)::uuid,md5('sc-demo-part-'||p)::uuid,
   12+i%8,5+i%6,i%5<>0,i%3<>0,case when i%5<>0 then base end,case when i%3<>0 then base/10 end) on conflict(id) do nothing;
 end loop;
 for i in 1..5 loop
  rid:=md5('sc-demo-request-'||i)::uuid;
  insert into sc_market.needs(id,buyer,title,part,code,maker,qty,kind,deadline,region,note)
  values(rid,md5('sc-demo-company-'||(i+1))::uuid,'[시연] '||labels[i]||' 긴급 교체',labels[i],'DEMO-'||codes[i],
   '[시연] '||names[i+1],2,case when i=5 then 'rent' else 'buy' end,current_date+i,regions[i+1],'[시연] 조립 라인 복구용입니다. 당일 출고 가능 여부를 알려 주세요.') on conflict(id) do nothing;
 end loop;
 for i in 1..2 loop
  iid:=md5('sc-demo-stock-'||i)::uuid;
  insert into sc_market.offers(need,stock,qty,price,delivery,note)
  values(md5('sc-demo-request-'||i)::uuid,iid,2,prices[i],current_date+1,'[시연] 익일 오전 공급 가능합니다.') on conflict(need,stock) do nothing;
  insert into sc_market.deals(id,buyer,stock,kind,qty,price,note,status)
  values(md5('sc-demo-deal-'||i)::uuid,md5('sc-demo-company-2')::uuid,md5('sc-demo-stock-'||i)::uuid,'buy',1,prices[i],'[시연] 예비 부품 구매',case when i=1 then 'waiting' else 'cancelled' end) on conflict(id) do nothing;
 end loop;
end $$;