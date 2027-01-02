import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

// This rehearsal never opens a network connection or reads project credentials.
const dir = "supabase/migrations/";
const migrations = readdirSync(dir).sort();
const sql = n => {
  const files = migrations.filter(f => f.startsWith(String(n).padStart(3, "0") + "_"));
  assert.equal(files.length, 1);
  return readFileSync(dir + files[0], "utf8");
};
const db = new PGlite();
const query = async (text, args = []) => (await db.query(text, args)).rows;
const snapshot = async source => {
  const result = {};
  for (const table of ["public.companies", "public.company_members", "public.parts",
    "public.inventories", "sc_market.deals", "sc_market.needs", "sc_market.offers"]) {
    result[table] = (await source.query(
      `select to_jsonb(t) - 'revision' as record from ${table} t order by id`
    )).rows;
    assert.ok(result[table].length);
  }
  return result;
};
const login = i => db.exec(`set role authenticated;
  set request.jwt.claim.sub='10000000-0000-0000-0000-00000000000${i}'`);
const market = async (action, payload = {}) =>
  (await query("select public.market($1,$2) data", [action, JSON.stringify(payload)]))[0].data;
const stock = async () => (await query(
  "select * from public.inventories where id=md5('sc-demo-stock-1')::uuid"
))[0];
const edit = s => query(
  "select public.update_inventory_checked($1,$2,$3,$4,true,true,$5,$6)",
  [s.id, s.revision, s.quantity, s.available_quantity, s.sale_price + 1, s.rental_price]
);
const legacy = "public.update_inventory(uuid,int,int,boolean,boolean,int,int)";
const checked = "public.update_inventory_checked(uuid,uuid,int,int,boolean,boolean,int,int)";
const rights = async () => {
  const [r] = await query(`select
    has_function_privilege('authenticated','${legacy}','execute') as old,
    has_function_privilege('anon','${legacy}','execute') as anonymous_old,
    has_function_privilege('authenticated','${checked}','execute') as current,
    has_function_privilege('anon','${checked}','execute') as anonymous_new`);
  assert.deepEqual(r, {old:false, anonymous_old:false, current:true, anonymous_new:false});
};

try {
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema supabase_migrations;
    create table supabase_migrations.schema_migrations(version text);
    create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated;`);
  for (let n = 1; n <= 12; n++) await db.exec(sql(n));
  await db.exec(readFileSync("supabase/seed.sql", "utf8"));
  await db.exec(`insert into auth.users select ('10000000-0000-0000-0000-00000000000'||i)::uuid
      from generate_series(1,2) i;
    insert into public.company_members(company_id,user_id,role)
      select md5('sc-demo-company-'||i)::uuid,
        ('10000000-0000-0000-0000-00000000000'||i)::uuid,'owner'
      from generate_series(1,2) i;`);
  const start = await stock();
  const day = (await query("select (current_date+1)::text d"))[0].d;
  await login(2);
  await market("order", {stock:start.id, kind:"rent", price:start.rental_price,
    qty:1, starts:day, ends:day, note:"upgrade rental"});
  await login(1);
  const {id} = (await market("transactions")).find(d => d.note === "upgrade rental");
  await market("approve", {id});
  await db.exec("reset role");
  // Simulate a purchase completed by the supplier on 012. It must not be posted twice.
  const historic=(await query("select id from sc_market.deals where kind='buy' and status='waiting'"))[0];
  await login(1);
  await market("approve",historic);
  await market("finish",historic);
  await db.exec("reset role");
  // Syntax check only. The local migration ledger is deliberately empty.
  await db.exec(readFileSync("tests/inventory-preflight.sql", "utf8"));
  const before = await snapshot(db);
  assert.equal(before["public.inventories"].length, 42);
  const backup = await db.dumpDataDir();
  const restored = new PGlite({loadDataDir:backup});
  try {
    assert.deepEqual(await snapshot(restored), before);
    assert.equal((await restored.query(`select has_function_privilege(
      'authenticated','${legacy}','execute') allowed`)).rows[0].allowed, true);
  } finally {
    await restored.close();
  }
  console.log("012 backup restored in a second PGlite instance");
  const upgrade = sql(13);
  const interrupted = upgrade.replace(/COMMIT;\s*$/, "SELECT 1/0; COMMIT;");
  assert.notEqual(interrupted, upgrade);
  await assert.rejects(db.exec(interrupted), {code:"22012"});
  await db.exec("rollback");
  assert.equal("revision" in await stock(), false);
  assert.equal((await query(`select has_function_privilege(
    'authenticated','${legacy}','execute') allowed`))[0].allowed, true);
  assert.deepEqual(await snapshot(db), before);
  console.log("interrupted 013 rolled back including privileges");
  await db.exec(upgrade);
  await rights();
  assert.deepEqual(await snapshot(db), before);
  assert.equal((await query("select count(distinct revision)::int n from public.inventories"))[0].n,42);
  console.log("013 preserved all seven tables", Object.values(before).map(a=>a.length));
  for (let n=14; n<=migrations.length; n++) {
    await db.exec(sql(n));
    await rights();
    const after = await snapshot(db);
    for (const [name,rows] of Object.entries(before)) {
      assert.equal(after[name].length,rows.length);
      rows.forEach(({record},i)=>{
        for(const [k,v] of Object.entries(record)) assert.deepEqual(after[name][i].record[k],v);
      });
    }
    console.log("preserved 012 records",n);
  }
  await login(2);
  const old=(await market("transactions")).find(d=>d.id===historic.id);
  assert.equal(old.status,"done");
  assert.equal(old.received_at,null);
  await assert.rejects(market("receive",historic),{code:"P0001"});
  await login(1);
  const initial = await stock();
  assert.equal(initial.available_quantity, start.available_quantity-2);
  await login(2);
  await assert.rejects(edit(initial), {code:"P0001"});
  await login(1);
  await edit(initial);
  const saved = await stock();
  assert.equal(saved.sale_price, initial.sale_price+1);
  assert.notEqual(saved.revision, initial.revision);
  await assert.rejects(edit(initial), {code:"P0001"});
  await assert.rejects(edit({...saved,revision:null}), {code:"P0001"});
  await market("finish", {id});
  await assert.rejects(edit(saved), {code:"P0001"});
  const returned = await stock();
  assert.notEqual(returned.revision, saved.revision);
  assert.equal(returned.available_quantity, start.available_quantity-1);
  await login(2);
  await market("order", {stock:start.id, kind:"buy", price:returned.sale_price,
    qty:1, note:"upgrade purchase"});
  await login(1);
  const purchase = (await market("transactions")).find(d=>d.note==="upgrade purchase");
  await market("approve", {id:purchase.id});
  await assert.rejects(edit(returned), {code:"P0001"});
  const final = await stock();
  assert.equal(final.quantity, start.quantity-2);
  assert.equal(final.available_quantity, start.available_quantity-2);
  console.log("checked edit, cross-company denial, stale edits, return and purchase OK");
} finally {
  await db.close();
}
