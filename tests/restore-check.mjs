// Consume a DPAPI-decrypted base64 snapshot on stdin only. No row contents in output.
import { PGlite } from "@electric-sql/pglite";
import { readdirSync, readFileSync } from "node:fs";

const db = new PGlite();
const tables = ["public.companies","public.company_members","public.parts","public.inventories","sc_market.needs","sc_market.offers","sc_market.deals"];
const migrations = readdirSync("supabase/migrations").sort();
const sql = index => readFileSync("supabase/migrations/"+migrations[index],"utf8");
let stage = "read";
try {
  let input = "";
  for await (const chunk of process.stdin) input += chunk;
  const data = JSON.parse(Buffer.from(input,"base64").toString("utf8"));
  if (data.members_linked !== data["public.company_members"].length) throw Error();
  stage = "schema";
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create schema auth; create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated; set timezone='UTC';`);
  for (let i=0;i<12;i++) await db.exec(sql(i));
  console.log((await db.query(`select proname,md5(regexp_replace(pg_get_functiondef(oid),'[[:space:]]+',' ','g')) definition
    from pg_proc where pronamespace='public'::regnamespace and proname in
    ('market','register_inventory','update_inventory','delete_inventory','register_company')`)).rows);
  stage = "linked identities";
  for (const m of data["public.company_members"])
    await db.query("insert into auth.users values ($1)",[m.user_id]);
  for (const t of tables) {
    stage = "restore "+t;
    await db.query(`insert into ${t} select * from jsonb_populate_recordset(null::${t},$1::jsonb)`,[JSON.stringify(data[t])]);
  }
  async function verify() {
    for (const t of tables) {
      stage = "compare "+t;
      const result = await db.query(`select jsonb_agg(to_jsonb(t) - array['revision','archived_at','deleted_at','received_at','received_stock','requested_specs','private_specs'] - (case when '${t}'='sc_market.needs' then 'part_id' else '__unused' end) order by id)=$1::jsonb as ok from ${t} t`,[JSON.stringify(data[t])]);
      if (!result.rows[0].ok) throw Error();
    }
  }
  await verify();
  console.log("012 restored and compared",tables.map(t=>data[t].length));
  stage = "upgrade";
  for (let i=12;i<migrations.length;i++) {
    stage=migrations[i];
    await db.exec(sql(i));
    await verify();
    console.log("verified", migrations[i]);
  }
  const {rows:[{n}]} = await db.query("select count(distinct revision)::int n from public.inventories");
  if (n !== data["public.inventories"].length) throw Error();
  console.log("013 compared, unique revisions",n);
} catch {
  console.error("Snapshot validation failed at",stage);
  process.exitCode = 1;
} finally {
  await db.close();
}
