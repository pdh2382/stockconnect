// Optional Windows-only two-session check. No app or Supabase environment used.
import { execFile, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { createServer } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import assert from "node:assert/strict";
import pg from "../coverage/pg-tools/node_modules/pg/lib/index.js";
import { promisify } from "node:util";

const bin = resolve("coverage/pg-tools/node_modules/@embedded-postgres/windows-x64/native/bin");
const cwd = mkdtempSync("coverage/pg-tools/race-");
const opts = {cwd,windowsHide:true,timeout:30000};
const password = randomUUID();
const pipe = "\\\\.\\pipe\\sc-"+randomUUID();
const pw = createServer(socket => socket.end(password+"\n"));
await new Promise(resolve=>pw.listen(pipe,resolve));
try {
  await promisify(execFile)(bin+"/initdb.exe",["-D","db","-U","postgres","-A","scram-sha-256",
    "--pwfile="+pipe,"--no-locale","-E","SQL_ASCII"],opts);
} finally {
  pw.close();
}
const portProbe = createServer();
await new Promise(resolve=>portProbe.listen(0,"127.0.0.1",resolve));
const port = portProbe.address().port;
await new Promise(resolve=>portProbe.close(resolve));
const ctl = (...args)=>execFileSync(bin+"/pg_ctl.exe",["-D","db","-w",...args],{...opts,stdio:"ignore"});
const sessions = [];
ctl("-l","server.log","-o","-h 127.0.0.1 -p "+port,"start");
try {
  // Windows initdb can include CP949 paths in its bootstrap SQL. Use a UTF8 test DB.
  const bootstrap = new pg.Client({host:"127.0.0.1",port,user:"postgres",database:"postgres",password,ssl:false});
  await bootstrap.connect();
  try { await bootstrap.query("create database qa encoding 'UTF8' template template0"); }
  finally { await bootstrap.end(); }
  for (let i=0;i<3;i++) {
    const db = new pg.Client({host:"127.0.0.1",port,user:"postgres",database:"qa",password,ssl:false});
    await db.connect();
    sessions.push(db);
    await db.query("set statement_timeout='10s'");
  }
  const [admin,a,b] = sessions;
  await admin.query("create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as $$select current_setting('request.jwt.claim.sub')::uuid$$; grant usage on schema auth to authenticated;");
  for (const file of readdirSync("supabase/migrations").sort())
    await admin.query(readFileSync("supabase/migrations/"+file,"utf8"));
  const owner = randomUUID(), buyer = randomUUID();
  await admin.query("insert into auth.users values ($1),($2)",[owner,buyer]);
  const login = async (db,id) => {
    await db.query("set role authenticated");
    await db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
  };
  await login(a,owner);
  await login(b,buyer);
  await a.query("select public.register_company('공급','1111111111','서울')");
  await b.query("select public.register_company('구매','2222222222','서울')");
  const stock = (await a.query("select public.register_inventory('모터','RACE','QA','모터',1,1,true,true,100,10) id")).rows[0].id;
  const market = async (db,action,p={}) => (await db.query("select public.market($1,$2) result",[action,p])).rows[0].result;
  const day = (await admin.query("select (current_date+1)::text d")).rows[0].d;
  for (let i=0;i<2;i++) await market(b,"order",{stock,qty:1,price:10,kind:"rent",note:"race",starts:day,ends:day});
  const [first,second] = await market(b,"transactions");
  await login(b,owner);
  const race = async (action,other,available,source=first,success=false) => {
    await a.query("begin");
    await market(a,action,{id:source.id});
    const pending = market(b,action,{id:other.id}).then(()=>null,e=>e.code);
    let blocked = false;
    for (let i=0;i<100 && !blocked;i++) {
      blocked = (await admin.query("select $1::int=any(pg_blocking_pids($2)) as blocked",[a.processID,b.processID])).rows[0].blocked;
      if (!blocked) await sleep(10);
    }
    assert.ok(blocked);
    await a.query("commit");
    assert.equal(await pending,success?null:"P0001");
    assert.deepEqual((await a.query("select quantity,available_quantity from public.inventories")).rows,[{quantity:action==="receive"?available:1,available_quantity:action==="receive"?0:available}]);
    console.log(action,"lock contention verified",success?"two successful receipts":"one rejection",available);
  };
  await race("approve",second,0);
  await race("finish",first,1);
  await a.query("select public.update_inventory_checked(id,revision,10,10,true,true,100,10) from public.inventories");
  await login(b,buyer);
  for(let i=0;i<3;i++) await market(b,"order",{stock,qty:1,price:100,kind:"buy",note:"receive-"+i});
  const orders=(await market(b,"transactions")).filter(d=>d.kind==="buy");
  for(const {id} of orders) await market(a,"approve",{id});
  await login(a,buyer);
  await race("receive",orders[1],2,orders[0],true);
  await race("receive",orders[2],3,orders[2]);
  assert.equal((await market(a,"transactions")).filter(d=>d.received_at).length,3);
  // Both sessions must really contend for the same row, not just run sequentially.
  async function contend(firstWrite,secondWrite,expected) {
    await a.query("begin");
    await firstWrite();
    const pending=secondWrite().then(()=>null,e=>e.code);
    let blocked=false;
    for(let i=0;i<100 && !blocked;i++) {
      blocked=(await admin.query("select $1::int=any(pg_blocking_pids($2)) as blocked",[a.processID,b.processID])).rows[0].blocked;
      if(!blocked) await sleep(10);
    }
    await a.query("commit");
    assert.ok(blocked);
    assert.equal(await pending,expected);
  }
  const snapshot=async db=>(await db.query("select id,revision,quantity from public.inventories where deleted_at is null")).rows[0];
  const remove=(db,row)=>db.query("select public.manage_inventory($1,$2,'delete')",[row.id,row.revision]);
  const order={stock,qty:7,price:100,kind:"buy",note:"last"};
  await market(b,"order",order);
  const last=(await market(b,"transactions")).find(t=>t.status==="waiting");
  await a.query("select public.update_inventory_checked(id,revision,0,0,false,false,null,null) from public.inventories");
  const target=await snapshot(a);
  await login(a,owner);
  await login(b,owner);
  const src=await snapshot(a);
  await contend(()=>market(a,"approve",{id:last.id}),()=>remove(b,src),"P0001");
  assert.equal((await snapshot(a)).quantity,0);
  await assert.rejects(remove(b,await snapshot(b)),/진행/);
  await login(a,buyer);
  await login(b,buyer);
  await assert.rejects(remove(b,target),/입고/);
  await contend(()=>market(a,"receive",{id:last.id}),()=>remove(b,target),"P0001");
  assert.equal((await snapshot(a)).quantity,7);
  await login(a,owner);
  await contend(async()=>{
    await a.query("select public.update_inventory_checked(id,revision,0,0,false,false,null,null) from public.inventories");
    await remove(a,await snapshot(a));
  },()=>market(b,"order",order),"P0001");
  assert.equal(await snapshot(a),undefined);
  assert.ok((await market(b,"transactions")).some(t=>t.id===last.id && t.status==="done"));
  console.log("delete vs approval, receipt and new order lock contention OK");
} finally {
  await Promise.all(sessions.map(c=>c.end()));
  ctl("-m","fast","stop");
}
