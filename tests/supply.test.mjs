import test from "node:test";
import assert from "node:assert/strict";
import { supplyOptions } from "../src/lib/supply.ts";
import { total } from "../src/lib/pricing.ts";
const stock = {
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
