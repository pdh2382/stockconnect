import assert from "node:assert/strict";

export async function receipts({db,query,rpc,login,manage}) {
  for(const f of ["market(text,jsonb)","manage_inventory(uuid,uuid,text)","inventory_status()","price_reference(uuid)","search_catalog(text,text,integer)","save_inventory(jsonb)","delete_inventory(uuid)"]) {
    const [row]=await query("select has_function_privilege('anon',$1,'execute') anon,has_function_privilege('authenticated',$1,'execute') member",["public."+f]);
    assert.deepEqual(row,{anon:false,member:!f.startsWith("delete_inventory")});
  }
  await db.exec("reset role; insert into auth.users select ('10000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(8,9) i");
  for(const i of [8,9]) {
    await login(i);
    await query("select public.register_company($1,$2,'경기')",["입고"+i,"777777777"+i]);
  }
  const save=async data=>(await query("select public.save_inventory($1) id",[data]))[0].id;
  const info=async id=>(await query("select * from public.inventories where id=$1",[id]))[0];
  const catalog=async q=>(await query("select public.search_catalog($1,'센서',0) x",[q]))[0].x;
  const price=async id=>(await query("select public.price_reference($1) x",[id]))[0].x;
  const base={name:"검사 센서",maker:"입고사",code:"REC-17",category:"센서",specs:{폭:"5mm"},
    quantity:10,available:10,sale:true,rent:true,price:700,daily:50};
  const source=await save(base);
  const part=(await info(source)).part_id;
  assert.equal((await price(part)).sale.count,0);
  await login(8);
  for(const q of ["입고사","검사 센서","17",""]) assert.equal((await catalog(q))[0].id,part);
  assert.deepEqual(await price(part),{sale:{min:700,max:700,count:1},rent:{min:50,max:50,count:1}});
  await login(6);
  const extra = await save({...base,part_id:part,price:810,rent:false});
  await login(8);
  assert.deepEqual(await price(part),{sale:{min:700,max:810,count:2},rent:{min:50,max:50,count:1}});
  await login(6);
  await save({...base,id:extra,revision:(await info(extra)).revision,available:0});
  await login(8);
  assert.deepEqual(await price(part),{sale:{min:700,max:700,count:1},rent:{min:50,max:50,count:1}});
  await assert.rejects(save({...base,specs:{폭:"7mm"}}),/같은 제조사/);
  const dest=await save({...base,part_id:part,quantity:2,available:1,price:910,daily:78,notes:{관리:"A"}});
  const other=await save({...base,maker:"다른 회사",specs:{폭:"6mm"}});
  assert.deepEqual(await price(part),{sale:{min:700,max:700,count:1},rent:{min:50,max:50,count:1}});
  const prior=await info(dest);
  assert.equal(await info(source),undefined);
  const order={kind:"buy",stock:source,price:700,qty:3,note:"일반 입고"};
  await rpc("order",order);
  const {id}=(await rpc("transactions"))[0];
  await login(9);
  for(const a of ["archive","restore","delete"])
    await assert.rejects(manage(dest,a,prior.revision),/권한/);
  await rpc("approve",{id});
  assert.deepEqual([(await info(source)).quantity,(await info(source)).available_quantity],[7,7]);
  await assert.rejects(rpc("receive",{id}));
  await login(8);
  assert.equal((await info(dest)).quantity,2);
  assert.equal((await rpc("transactions")).filter(d=>d.status==="approved").reduce((n,d)=>n+d.qty,0),3);
  await assert.rejects(rpc("cancel",{id}));
  await db.exec("reset role; insert into auth.users values ('10000000-0000-0000-0000-000000000010'); insert into public.company_members(company_id,user_id,role) select company_id,'10000000-0000-0000-0000-000000000010','member' from public.company_members where user_id='10000000-0000-0000-0000-000000000008'; set role authenticated; set request.jwt.claim.sub='10000000-0000-0000-0000-000000000010'");
  await assert.rejects(rpc("receive",{id}),/관리자만/);
  await login(8);
  await assert.rejects(manage(dest,"archive"));
  await db.exec(`reset role;
    create function sc_market.fail_receipt() returns trigger language plpgsql as $$
    begin raise exception 'forced receipt error'; end $$;
    create trigger fail_receipt before update of received_at on sc_market.deals
    for each row execute function sc_market.fail_receipt();`);
  await login(8);
  await assert.rejects(rpc("receive",{id}),/forced receipt error/);
  assert.deepEqual(await info(dest),prior);
  assert.equal((await rpc("transactions"))[0].status,"approved");
  await db.exec("reset role; drop trigger fail_receipt on sc_market.deals");
  await login(8);
  await rpc("receive",{id});
  const received=await info(dest);
  assert.notEqual(prior.revision,received.revision);
  assert.deepEqual(received,{...prior,quantity:5,revision:received.revision});
  assert.equal((await info(other)).quantity,10);
  assert.equal((await rpc("transactions"))[0].status,"done");
  await assert.rejects(rpc("receive",{id}));
  await assert.rejects(save({...base,id:dest,revision:prior.revision}),/변경/);
  await login(9);
  const before=await info(source);
  await manage(source,"archive");
  const archived=await info(source);
  assert.equal(archived.quantity,7);
  await assert.rejects(save({...base,id:source,revision:archived.revision,available:0}),/보관/);
  await login(8);
  assert.deepEqual(await rpc("search",{id:source}),[]);
  assert.equal((await price(part)).rent.count,0);
  await assert.rejects(rpc("order",order));
  await login(9);
  await assert.rejects(manage(source,"restore",before.revision));
  await manage(source,"restore");
  assert.equal((await info(source)).available_quantity,0);
  await save({...base,id:source,revision:(await info(source)).revision,quantity:0,available:0});
  const zero=await info(source);
  for(const [quantity,available] of [[10,11],[0,1],[10,-1],[10,1.5],[-1,0]]) {
    for(const params of [{code:"INVALID"},{id:source,revision:zero.revision}])
      await assert.rejects(save({...base,...params,quantity,available}));
  }
  assert.equal((await info(source)).revision,zero.revision);
  await manage(source,"archive");
  await assert.rejects(manage(source,"delete",zero.revision),/변경/);
  await manage(source,"delete");
  const deleted=await info(source);
  assert.ok(deleted.deleted_at && !deleted.archived_at);
  await assert.rejects(manage(source,"restore"));
  await assert.rejects(save({...base,id:source,revision:deleted.revision}),/삭제/);
  assert.ok(!(await query("select public.inventory_status() flags"))[0].flags[source]);
  assert.ok((await rpc("transactions")).some(t=>t.id===id && t.status==="done"));
  await login(8);
  assert.deepEqual(await rpc("search",{id:source}),[]);
  assert.equal((await price(part)).sale.count,0);
  await assert.rejects(rpc("order",order));
  await save({...base,id:dest,revision:(await info(dest)).revision,quantity:0,available:0});
  await manage(dest,"delete");
  await login(9);
  const fresh=await save({...base,part_id:part});
  assert.notEqual(fresh,source);
  await login(8);
  await rpc("order",{...order,stock:fresh});
  const next=(await rpc("transactions")).find(t=>t.status==="waiting");
  await login(9);
  await assert.rejects(manage(fresh,"delete"),/진행/);
  await rpc("approve",{id:next.id});
  await login(8);
  await rpc("receive",{id:next.id});
  const [replacement]=await query("select * from public.inventories where part_id=$1 and deleted_at is null",[part]);
  assert.notEqual(replacement.id,dest);
  assert.equal(replacement.quantity,3);
  assert.ok((await info(dest)).deleted_at);
  assert.equal((await rpc("transactions")).filter(t=>t.status==="done").length,2);
  await login(8);
  const deadline=(await query("select (current_date+2)::text d"))[0].d;
  const request={title:"부품",part:"수기",maker:"수기",code:"미등록",kind:"buy",region:"경기",deadline,qty:1,note:"테스트"};
  await rpc("request",{...request,part_id:part});
  const linked=(await rpc("requests")).find(r=>r.part_id===part);
  assert.equal(linked.code,base.code);
  assert.deepEqual(linked.catalog_specs,base.specs);
  await rpc("request",{...request,requested_specs:"규격 원문"});
  assert.equal((await catalog("미등록")).length,0);
  assert.ok((await rpc("requests")).some(n=>n.requested_specs==="규격 원문"));
  console.log("receipt 10/2 -> 7/2 -> 7/5, rollback, catalog, prices, archive and history OK");
}
