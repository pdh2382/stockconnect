// Loopback adapter for the two fictional companies. Never reads .env or contacts Supabase.
import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";

const calls = new Map([
  ["save_inventory", ["p_data"]],
  ["price_reference", ["p_part"]],
  ["search_catalog", ["p_query","p_category","p_offset"]],
  ["register_company", ["p_name","p_business_number","p_region","p_industry","p_address","p_phone","p_description"]],
  ["market", ["action", "payload"]],
  ["manage_inventory", ["p_inventory_id","p_revision","p_action"]],
  ["inventory_status", []],
  ["update_inventory_checked", ["p_inventory_id", "p_revision", "p_quantity", "p_available_quantity",
    "p_is_for_sale", "p_is_for_rent", "p_sale_price", "p_rental_price"]],
  ["register_inventory", ["p_name","p_part_number","p_manufacturer","p_category","p_quantity",
    "p_available_quantity","p_is_for_sale","p_is_for_rent","p_sale_price","p_rental_price","p_specifications","p_description"]],
]);

async function rest(tx, path, params, body, single) {
  const name = path.slice("/rest/v1/rpc/".length);
  if (body && path.startsWith("/rest/v1/rpc/") && calls.has(name)) {
    const keys = calls.get(name);
    const args = keys.map(k => typeof body[k] === "object" && body[k] !== null ? JSON.stringify(body[k]) : body[k]);
    const placeholders = keys.map((_,i) => "$" + (i+1)).join(",");
    return (await tx.query(`select public.${name}(${placeholders}) result`,args)).rows[0].result;
  }
  const table = path.slice("/rest/v1/".length);
  if (body || !["companies","company_members","inventories","parts"].includes(table)) throw Error("unsupported");
  const args = [];
  const filters = [];
  for (const key of ["user_id","company_id","id","manufacturer","part_number","name"]) {
    const value = params.get(key);
    if (!value) continue;
    const like = value.startsWith("ilike.");
    args.push(value.slice(like ? 6 : 3));
    filters.push(`t.${key} ${like ? "ilike" : "="} $${args.length}`);
  }
  const stock = table === "inventories";
  if (stock && params.get("deleted_at")==="is.null") filters.push("t.deleted_at is null");
  const sql = `select t.* ${stock ? ",to_jsonb(p) parts" : ""} from public.${table} t
    ${stock ? "join public.parts p on p.id=t.part_id" : ""}
    ${filters.length ? "where "+filters.join(" and ") : ""}
    order by ${params.get("order")==="created_at.desc" ? "t.created_at desc" : "t.id"}
    limit $${args.length+1} offset $${args.length+2}`;
  const rows = (await tx.query(sql,[...args,params.get("limit") || 1000,params.get("offset") || 0])).rows;
  if (single && rows.length !== 1) throw Error("expected one row");
  return single ? rows[0] : rows;
}

export async function localDatabase(host, empty=false) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users(id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    grant usage on schema auth to authenticated; set timezone='Asia/Seoul';`);
  const files = readdirSync("supabase/migrations").filter(f=>f.endsWith(".sql")).sort();
  if (files.length<17 || files.some((f,i)=>parseInt(f,10)!==i+1)) throw Error("격리 DB 마이그레이션 순서를 확인하세요.");
  for (const file of files)
    await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
  await db.query("select revision, deleted_at, archived_at, private_specs from public.inventories limit 0");
  console.log(host+" · 격리 메모리 DB(PGlite) · 종료 시 삭제 · 가상 정보만 사용 · migrations",files.length,empty?"empty":"seed");
  if (!empty) await db.exec(readFileSync("supabase/seed.sql","utf8").replaceAll("[시연] ","").replaceAll("공모전용 가상 기업입니다.","산업설비 전문 기업입니다.").replaceAll("가상의 시연용 부품입니다.","산업설비용 부품입니다."));
  const accounts = [];
  for (const i of [1,2]) {
    const id = randomUUID();
    await db.query("insert into auth.users values ($1)",[id]);
    if (!empty) await db.query("insert into public.company_members(company_id,user_id,role) values(md5($1)::uuid,$2,'owner')",["sc-demo-company-"+i,id]);
    accounts.push({id,email:"demo"+i+"@example.invalid",pass:randomUUID(),token:randomUUID()});
  }
  const server = createServer(async (req,res) => {
    if (req.headers.origin && req.headers.origin !== host) return res.writeHead(403).end();
    res.setHeader("Access-Control-Allow-Origin",host);
    res.setHeader("Access-Control-Allow-Headers","*");
    res.setHeader("Access-Control-Allow-Methods","GET,POST,OPTIONS");
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Content-Type","application/json");
    if (req.method === "OPTIONS") return res.end();
    const send = (data,code=200) => res.writeHead(code).end(JSON.stringify(data));
    try {
      const {pathname,searchParams} = new URL(req.url,host);
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const body = raw ? JSON.parse(raw) : null;
      const login = pathname === "/auth/v1/token";
      const account = accounts.find(a => login ? a.email===body?.email && a.pass===body?.password :
        req.headers.authorization === "Bearer "+a.token);
      if (!account) return send({message:"Local session required"},401);
      const {id,email,token} = account;
      const user = {id,email,role:"authenticated",aud:"authenticated",app_metadata:{},user_metadata:{}};
      if (login) return send({access_token:token,refresh_token:randomUUID(),token_type:"bearer",expires_in:86400,user});
      if (pathname === "/auth/v1/user") return send(user);
      if (pathname === "/auth/v1/logout") return send({});
      if (!pathname.startsWith("/rest/v1/")) return send({},404);
      const result = await db.transaction(async tx => {
        await tx.exec("set local role authenticated");
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[id]);
        return rest(tx,pathname,searchParams,body,req.headers.accept?.includes("vnd.pgrst.object"));
      });
      send(result);
    } catch (e) {
      console.warn("local adapter",req.url.split("?")[0],e.code || "unsupported");
      send({code:e.code,message:e.code==="P0001" ? e.message : "Local query failed"},400);
    }
  });
  await new Promise((resolve,reject) => server.once("error",reject).listen(0,"127.0.0.1",resolve));
  return {
    accounts, url:"http://127.0.0.1:"+server.address().port,
    async close() { server.close(); server.closeAllConnections(); await db.close(); },
  };
}
