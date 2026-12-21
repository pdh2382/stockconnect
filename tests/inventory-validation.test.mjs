import assert from "node:assert/strict";
import test from "node:test";
import { catalogSearchPattern, parseInventoryForm } from "../src/lib/inventory/validation.ts";

const id = "442b7c04-b108-4acd-9844-816f2a960257";
function inventory(values = {}) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ mode: "existing", part_id: id, quantity: "6", available_quantity: "0", ...values })) {
    form.set(key, value);
  }
  return parseInventoryForm(form);
}

test("validates a selected catalog part and defaults to no trade", () => {
  const { data } = inventory();
  assert.deepEqual(data.part, { kind: "existing", id });
  assert.equal(data.quantity, 6);
  assert.equal(data.available, 0);
  assert.equal(data.salePrice, null);
});

test("normalizes new parts without changing the catalog key", () => {
  const { data } = inventory({ mode: "new", name: " Bearing ", part_number: " 6205-2RS ", manufacturer: " 제조사 ", category: "베어링", description: " " });
  assert.equal(data.part.kind, "new");
  assert.equal(data.part.part_number, "6205-2RS");
  assert.equal(data.part.manufacturer, "제조사");
  assert.equal(data.part.description, null);
});

test("rejects missing new part metadata and invalid existing IDs", () => {
  assert.ok(inventory({ mode: "new", name: "Bearing" }).error);
  assert.ok(inventory({ part_id: "not-a-uuid" }).error);
});

test("rejects invalid quantities and a count beyond the PostgreSQL integer limit", () => {
  for (const quantity of ["", "-1", "2.4", "2e3", "2147483648"]) {
    assert.ok(inventory({ quantity }).error, quantity);
  }
  assert.ok(inventory({ available_quantity: "7", is_for_sale: "on", sale_price: "2000" }).error);
});

test("requires an enabled trade and positive prices, ignores inactive prices", () => {
  assert.ok(inventory({ available_quantity: "1" }).error);
  assert.ok(inventory({ is_for_sale: "on", sale_price: "0" }).error);
  assert.ok(inventory({ is_for_rent: "on" }).error);
  const { data } = inventory({ available_quantity: "3", is_for_rent: "on", rental_price: "1500", sale_price: "7" });
  assert.equal(data.rentalPrice, 1500);
  assert.equal(data.salePrice, null);
});

test("catalog searches escape percent, underscore and backslash", () => {
  assert.equal(catalogSearchPattern(String.raw` AB_50%\X `), String.raw`%AB\_50\%\\X%`);
});
