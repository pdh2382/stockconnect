import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth; create table auth.users(id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to authenticated; set timezone='Asia/Seoul';`);
for (const file of readdirSync("supabase/migrations").sort())
  await db.exec(readFileSync("supabase/migrations/" + file, "utf8"));
console.log("migrations OK");

await db.exec(readFileSync("tests/inventory-db.sql", "utf8"));
const query = async (sql, args = []) => (await db.query(sql, args)).rows;
const rpc = async (action, p = {}) =>
  (
    await query("select public.market($1,$2) as result", [
      action,
      JSON.stringify(p),
    ])
  )[0].result;
const login = (i) =>
  db.exec(
    "set role authenticated; set request.jwt.claim.sub='10000000-0000-0000-0000-00000000000" +
      i +
      "'",
  );
await db.exec(
  "reset role; insert into auth.users select ('10000000-0000-0000-0000-00000000000'||i)::uuid from generate_series(4,6) i",
);
for (const i of [4, 5, 6]) {
  await login(i);
  await query("select public.register_company($1,$2,'부산')", [
    "기업" + i,
    "900000000" + i,
  ]);
}
await login(5);
const stock = (
  await query(
    "select public.register_inventory('모터','SC1','Maker','모터',10,7,true,true,1200,100) id",
  )
)[0].id;
await query(
  "select public.register_inventory('숨김','SC2','Maker','모터',5,0)",
);
const spare = (await query(
  "select public.register_inventory('여분','SC3','Maker','모터',2,2,true,false,100,null) id",
))[0].id;
const version = (await query("select revision from public.inventories where id=$1",[spare]))[0].revision;
await query("select public.update_inventory_checked($1,$2,4,3,false,true,null,200)", [spare,version]);
assert.deepEqual(await query("select quantity,available_quantity,is_for_sale,is_for_rent,sale_price,rental_price from public.inventories where id=$1",[spare]),
  [{quantity:4,available_quantity:3,is_for_sale:false,is_for_rent:true,sale_price:null,rental_price:200}]);
const manage=(id,action,rev)=>query("select public.manage_inventory($1,coalesce($2::uuid,(select revision from public.inventories where id=$1)),$3)",[id,rev??null,action]);
await assert.rejects(query("select public.delete_inventory($1)",[spare]),{code:"42501"});
await assert.rejects(manage(spare,"delete"),/0개/);
await assert.rejects(manage(spare,"archive",version),/변경/);
await manage(spare,"archive");
assert.deepEqual(await query("select quantity,available_quantity,is_for_rent from public.inventories where id=$1",[spare]),[{quantity:4,available_quantity:0,is_for_rent:false}]);
await manage(spare,"restore");
await query("select public.update_inventory_checked(id,revision,0,0,false,false) from public.inventories where id=$1",[spare]);
await manage(spare,"delete");
assert.deepEqual(await query("select id from public.inventories where id=$1",[spare]),[]);
assert.equal((await query("select id from public.parts where part_number='SC3'")).length,1);
console.log("inventory edit, delete and catalog retention OK");
const counts = async (t, v) =>
  assert.deepEqual(
    await query(
      "select quantity,available_quantity from public.inventories where id=$1",
      [stock],
    ),
    [{ quantity: t, available_quantity: v }],
  );
const order = { stock, qty: 4, kind: "buy", price: 1200, note: "테스트" };
await assert.rejects(rpc("order", order));
await login(4);
assert.equal((await rpc("search", { q: "SC2" })).length, 0);
assert.equal(
  (
    await rpc("search", {
      q: "SC1",
      region: "부산",
      category: "모터",
      kind: "rent",
    })
  )[0].qty,
  7,
);
assert.equal(
  (await query("select * from public.inventories where id=$1", [stock])).length,
  0,
);
await assert.rejects(query("select public.delete_inventory($1)", [stock]));
await assert.rejects(
  query("select public.update_inventory_checked($1,(select revision from public.inventories where id=$1),10,2,true,true,100,100)", [stock]),
);
for (const p of [
  { price: 1 },
  { qty: 8 },
  { qty: -1 },
  { kind: "rent", price: 100 },
])
  await assert.rejects(rpc("order", { ...order, ...p }));
await rpc("order", order);
const cancelled = (await rpc("transactions"))[0].id;
await rpc("cancel", {id:cancelled});
assert.equal((await rpc("transactions"))[0].status,"cancelled");
await rpc("order", order);
await rpc("order", order);
const [one, two] = (await rpc("transactions")).filter(t => t.status === "waiting");
await db.exec(`reset role;
  insert into auth.users values ('10000000-0000-0000-0000-000000000007');
  insert into public.company_members(company_id,user_id,role)
    select company_id,'10000000-0000-0000-0000-000000000007','member'
    from public.company_members where user_id='10000000-0000-0000-0000-000000000005'`);
await login(7);
for (const action of ["delete","archive","restore"]) await assert.rejects(manage(stock,action),/권한/);
assert.equal((await rpc("transactions")).length, 3);
for (const action of ["approve", "reject"])
  await assert.rejects(rpc(action, { id: one.id }), /관리자만/);
await assert.rejects(query(
  "select public.update_inventory_checked(id,revision,10,7,true,true,500,100) from public.inventories where id=$1",
  [stock],
), /수정 권한/);
await login(6);
assert.equal((await query("select * from public.companies")).length, 1);
assert.deepEqual(await query("select * from public.inventories"), []);
assert.deepEqual(await rpc("transactions"), []);
await assert.rejects(rpc("approve", { id: one.id }));
await assert.rejects(rpc("reject", { id: one.id }));
await assert.rejects(query("select * from sc_market.deals"));
await login(5);
await query("select public.update_inventory_checked($1,(select revision from public.inventories where id=$1),10,7,true,true,1300,100)", [
  stock,
]);
const previous = (await query("select revision from public.inventories where id=$1", [stock]))[0];
await rpc("approve", { id: one.id });
await assert.rejects(query(
  "select public.update_inventory_checked($1,$2,10,7,true,true,1300,100)",
  [stock, previous.revision],
), /재고가 변경/);
await assert.rejects(query("select public.update_inventory($1,10,7,true,true,1300,100)", [stock]),
  { code: "42501" });
console.log("stale edit and legacy write blocked");
await counts(6, 3);
for (const t of [one, two]) await assert.rejects(rpc("approve", { id: t.id }));
await rpc("reject", { id: two.id });
assert.equal((await rpc("transactions")).find(t=>t.id===two.id).status,"rejected");
await counts(6,3);
await assert.rejects(rpc("finish", {id:one.id}));
await assert.rejects(rpc("receive", {id:one.id}));
await login(4);
await rpc("receive", {id:one.id});
await assert.rejects(rpc("receive", {id:one.id}));
assert.deepEqual(await query("select quantity,available_quantity,is_for_sale,is_for_rent from public.inventories"),
  [{quantity:4,available_quantity:0,is_for_sale:false,is_for_rent:false}]);
assert.equal(
  (await rpc("transactions")).find((t) => t.status === "done").price,
  1200,
);
console.log("A purchase + price snapshot OK");
const starts = (await query("select current_date::text d"))[0].d;
const rent = {
  ...order,
  kind: "rent",
  qty: 2,
  price: 100,
  starts,
  ends: starts,
};
for (const invalid of [
  { price: 1 }, { ends: null }, { ends: "2001-01-01" },
  { starts: "2001-01-01", ends: "2001-01-02" },
]) await assert.rejects(rpc("order", { ...rent, ...invalid }), {code:"P0001"});
await rpc("order", rent);
const id = (await rpc("transactions"))[0].id;
await login(5);
await rpc("approve", { id });
await counts(6, 1);
await assert.rejects(
  query("select public.update_inventory_checked($1,(select revision from public.inventories where id=$1),6,6,true,true,1300,100)", [stock]),
);
await assert.rejects(query("select public.delete_inventory($1)", [stock]));
await rpc("finish", { id });
await assert.rejects(rpc("finish", { id }));
await counts(6, 3);
console.log("B rental + guard + return OK");
await login(4);
await rpc("request", {
  title: "긴급",
  part: "모터",
  code: "SC1",
  maker: "Maker",
  qty: 2,
  kind: "buy",
  region: "부산",
  deadline: starts,
  note: "테스트",
});
const need = (await rpc("requests"))[0].id;
await login(5);
await rpc("offer", {
  id: need,
  stock,
  qty: 2,
  price: 1250,
  delivery: starts,
  note: "배송",
});
await login(6);
assert.equal((await rpc("requests"))[0].proposals, null);
const alternative = (await query(
  "select public.register_inventory('모터','SC1','Maker','모터',3,3,true,false,1400,null) id",
))[0].id;
await rpc("offer", {
  id: need, stock: alternative, qty: 2, price: 1400, delivery: starts, note: "배송",
});
await assert.rejects(manage(alternative,"archive"),/제안/);
await assert.rejects(manage(alternative,"delete"),/제안/);
await db.exec("reset role");
await assert.rejects(query("delete from public.inventories where id=$1",[alternative]),{code:"23503"});
await login(5);
assert.equal((await rpc("requests"))[0].proposals.length, 1);
await login(4);
assert.deepEqual((await rpc("requests"))[0].proposals.map(f => f.price), [1250, 1400]);
const accept = { id: need, offer: (await rpc("requests"))[0].proposals[0].id };
// An intervening stock change must roll back the close and offer updates.
await login(5);
await query("select public.update_inventory_checked($1,(select revision from public.inventories where id=$1),6,1,true,true,1300,100)", [
  stock,
]);
await login(4);
await assert.rejects(rpc("accept", accept), /거래 가능한 수량/);
const unchanged = (await rpc("requests"))[0];
assert.equal(unchanged.closed, false);
assert.equal(unchanged.proposals[0].status, "waiting");
assert.ok(!(await rpc("transactions")).some((d) => d.need === need));
await login(5);
await counts(6, 1);
await query("select public.update_inventory_checked($1,(select revision from public.inventories where id=$1),6,3,true,true,1300,100)", [
  stock,
]);
await login(4);
await rpc("accept", accept);
const offers = (await rpc("requests"))[0].proposals;
assert.deepEqual(offers.map(f => f.status), ["accepted", "rejected"]);
await assert.rejects(rpc("accept", { id: need, offer: offers[1].id }));
await assert.rejects(rpc("accept", accept));
assert.equal((await rpc("transactions"))[0].need, need);
await login(5);
await counts(4, 1);
await assert.rejects(manage(stock,"archive"),/진행/);
await login(4);
await rpc("receive",{id:(await rpc("transactions")).find(t=>t.need===need).id});
assert.deepEqual(await query("select quantity,available_quantity from public.inventories"),[{quantity:6,available_quantity:0}]);
await login(5);
await manage(stock,"archive");
await manage(stock,"restore");
await db.exec("reset role");
await assert.rejects(query("delete from public.inventories where id=$1",[stock]),{code:"23503"});
await login(6);
await query("select public.update_inventory_checked(id,revision,0,0,false,false,null,null) from public.inventories where id=$1",[alternative]);
await manage(alternative,"delete");
assert.ok((await query("select deleted_at from public.inventories where id=$1",[alternative]))[0].deleted_at);
await login(4);
assert.equal((await rpc("requests"))[0].proposals.length,2);
console.log("C urgent offer OK");
await db.exec("reset role; set role anon");
await assert.rejects(rpc("search"));
await assert.rejects(query("select * from sc_market.deals"));
console.log("D isolation OK");
await (await import("./receipts.mjs")).receipts({db,query,rpc,login,manage});
await db.exec("reset role");
for (let i = 0; i < 2; i++)
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
assert.equal(
  (
    await query(
      "select count(*)::int n from public.inventories i join public.companies c on c.id=i.company_id where c.name like '[시연]%'",
    )
  )[0].n,
  42,
);
console.log("seed twice OK");
await db.close();
