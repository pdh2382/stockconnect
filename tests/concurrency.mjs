import { readFileSync } from "node:fs";
// Opt-in only. Creates two rental records for the contest fixtures.
import { createClient } from "@supabase/supabase-js";
import assert from "node:assert/strict";
let input = "";
for await (const chunk of process.stdin) input += chunk;
const accounts = JSON.parse(input);
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
assert.equal(
  new URL(url).origin,
  "https://" +
    readFileSync("supabase/.temp/project-ref", "utf8").trim() +
    ".supabase.co",
);
const connect = () =>
  createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
const visitor = connect();
assert.ok((await visitor.rpc("market", { action: "search" })).error);
const [supplier, buyer] = await Promise.all(
  accounts.map(async ({ email, pass }, index) => {
    const db = connect();
    const { data, error } = await db.auth.signInWithPassword({
      email,
      password: pass,
    });
    assert.ifError(error);
    assert.equal(data.user.app_metadata.sc_fixture, "contest-" + (index + 1));
    return db;
  }),
);
const rpc = (db, action, payload = {}) => db.rpc("market", { action, payload });
const ok = async (req) => {
  const { data, error } = await req;
  assert.ifError(error);
  return data;
};
const [item] = await ok(
  rpc(buyer, "search", { q: "DEMO-PR18", region: "경기", kind: "rent" }),
);
assert.equal(item.supplier, "[시연] 해솔정밀");
assert.ok(!("quantity" in item));
const stock = item.id;
const counts = async (db) =>
  ok(
    db
      .from("inventories")
      .select("quantity,available_quantity")
      .eq("id", stock),
  );
assert.deepEqual(await counts(buyer), []);
const [before] = await counts(supplier);
assert.equal(before.available_quantity, item.qty);
const starts = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
const stamp = "[시연] 동시성 검증 " + Date.now();
const payload = {
  stock,
  price: item.rent,
  kind: "rent",
  qty: item.qty,
  starts,
  ends: starts,
  note: stamp,
};
assert.ok((await rpc(supplier, "order", payload)).error);
assert.ok((await rpc(buyer, "order", { ...payload, qty: item.qty + 1 })).error);
assert.ok(
  (await rpc(buyer, "order", { ...payload, price: item.rent + 10 })).error,
);
console.log("anon, private inventory, self, excess and changed price denied");
for (const tag of ["A", "B"])
  await ok(rpc(buyer, "order", { ...payload, note: stamp + tag }));
const rows = (await ok(rpc(supplier, "transactions"))).filter((t) =>
  t.note.startsWith(stamp),
);
assert.equal(rows.length, 2);
assert.ok((await rpc(buyer, "approve", { id: rows[0].id })).error);
const results = await Promise.all(
  rows.map(({ id }) => rpc(supplier, "approve", { id })),
);
assert.equal(results.filter((r) => !r.error).length, 1);
const winner = rows[results.findIndex((r) => !r.error)].id;
const loser = rows[results.findIndex((r) => r.error)].id;
assert.deepEqual(await counts(supplier), [
  { ...before, available_quantity: 0 },
]);
assert.ok((await rpc(supplier, "approve", { id: winner })).error);
await ok(rpc(buyer, "cancel", { id: loser }));
const returns = await Promise.all(
  [1, 2].map(() => rpc(supplier, "finish", { id: winner })),
);
assert.equal(returns.filter((r) => !r.error).length, 1);
assert.deepEqual(await counts(supplier), [before]);
console.log("concurrent requests: 1 approval, 1 return, stock fully restored");
