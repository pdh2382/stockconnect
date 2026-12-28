import test from "node:test";
import assert from "node:assert/strict";
import { supplyOptions, comparison, matchingNeeds } from "../src/lib/supply.ts";
import { total } from "../src/lib/pricing.ts";
const stock = {
  qty: 3,
  code: "AX-42",
  maker: "A",
  buy: true,
  rent: true,
  sale: 100,
  rental: 5,
};
test("prioritize exact codes and exclude previous supplier offers and incompatible modes", () => {
  const options = supplyOptions(
    {
      kind: "rent",
      code: " ax-42 ",
      proposals: [{ code: "AX-42", maker: "B" }],
    },
    [
      { ...stock, code: "AX-420" },
      { ...stock, maker: "B" },
      { ...stock, rent: false },
      stock,
    ],
  );
  assert.deepEqual(
    options.map((s) => [s.code, s.price, s.matches]),
    [
      ["AX-42", 5, true],
      ["AX-420", 5, false],
    ],
  );
  assert.equal(
    supplyOptions({ kind: "buy", code: "AX-42", proposals: null }, [stock])[0]
      .price,
    100,
  );
});
test("rental total includes both calendar dates across a month boundary", () => {
  assert.equal(total(1250, 2, "2027-01-31", "2027-02-01"), "5,000원");
  assert.equal(total(1250, 1, "2027-01-31", "2027-01-31"), "1,250원");
});

test("match only open external requests with available stock", () => {
  const n = { kind: "buy", code: stock.code, days: 0, maker: "B" };
  assert.deepEqual(matchingNeeds([n,{...n,mine:true},{...n,closed:true},{...n,days:-1}], [stock]), [n]);
  assert.equal(supplyOptions(n,[stock])[0].sameMaker,false);
  assert.deepEqual(matchingNeeds([n],[{...stock,qty:0}]),[]);
});
test("compare eligible offers and retain ties", () => {
  const a = {status:"waiting",price:20,delivery:"2027-01-02"};
  const b = {...a,delivery:"2027-01-03"};
  const c = {...a,price:1,delivery:"2026-12-31"};
  const labels = comparison({proposals:[a,b,c]}, "2027-01-01");
  assert.equal(labels(a).length,2);
  assert.deepEqual(labels(b),["최저 단가"]);
  assert.deepEqual(labels(c),[]);
});
