import assert from "node:assert/strict";
export async function inspect({ buyer, supplier, visit, loginAgain }) {
  const stage = "release";
  for (const width of [390, 1366]) {
    for (const [name, path, p = buyer] of [
      ["home", "/"],
      ["dashboard", "/dashboard"],
      ["supplier", "/dashboard", supplier],
      ["search", "/search?q=DEMO-6205"],
      ["empty", "/search?q=DEMO-Z999&region=경기&kind=rent"],
      ["requests", "/requests", supplier],
      ["transactions", "/transactions"],
      ["inventory", "/inventory", supplier],
      ["new", "/inventory/new", supplier],
    ]) {
      await p.setViewportSize({ width, height: 900 });
      await visit(p, path);
      await p.waitForLoadState("load");
      const shot = async (key) => {
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
          0,
          key,
        );
        console.log(key, width);
        await p.screenshot({
          path: "coverage/qa/" + stage + "/" + key + width + ".png",
          fullPage: true,
        });
      };
      await shot(name);
      if (name === "new") {
        await p.getByRole("button",{name:"다음 8개 →"}).click();
        await p.getByText(/최근 등록 부품 · 2페이지/).waitFor();
        await p.getByRole("button",{name:"← 이전"}).click();
        await p.getByText(/최근 등록 부품 · 1페이지/).waitFor();
        await p
          .locator("main form input:visible")
          .first()
          .fill("DEMO-QA-MISSING");
        await p.locator("main form button:visible").first().click();
        await p.getByText(/신규 등록하기/).click();
        await p
          .getByLabel(/규격 메모/)
          .first()
          .fill("내경 25 mm");
        await shot("spec");
      }
      if (name === "requests") {
        await p.locator("nav a[href*=match]").last().click();
        await p.waitForURL("**/requests?view=match");
        await p.getByText(/마감 전 타사 요청/).waitFor();
        await shot("match");
      }
      if (name === "search") {
        await p.locator("a.result").first().click();
        await p.locator("[name=qty]").waitFor();
        await shot("detail");
      }
      if (name === "empty") {
        await p.locator('main a[href^="/requests"]').first().click();
        await p.locator("summary").first().waitFor();
        assert.equal(
          await p.locator("details [name=region]").inputValue(),
          "경기도",
        );
        assert.equal(await p.locator("[name=code]").inputValue(), "DEMO-Z999");
        assert.equal(
          await p.locator("details [name=kind]").inputValue(),
          "rent",
        );
        assert.ok(await p.locator("[name=deadline]").isVisible());

        await shot("requestForm");
      }
    }
  }
  for (const query of [
    "베어링",
    "온결모션",
    "DEMO-6205&category=베어링&kind=rent&region=경기",
  ]) {
    await visit(buyer, "/search?q=" + query);
    await buyer
      .locator("a.result")
      .filter({ hasText: "DEMO-6205" })
      .first()
      .waitFor();
  }
  if (!loginAgain) return;
  await buyer.getByRole("button", { name: "로그아웃" }).click();
  await buyer.getByRole("link", { name: "로그인" }).first().waitFor();
  await visit(buyer, "/signup");
  await buyer.locator("#email").fill("qa@example.invalid");
  await buyer.locator("#password").fill("short");
  await buyer.locator("#confirmPassword").fill("short");
  await buyer.locator("form button[type=submit]").click();
  assert.equal(
    await buyer.locator("#password").evaluate((el) => el.validity.tooShort),
    true,
  );
  await buyer.locator("#password").fill("invalid-example");
  await buyer.locator("form button[type=submit]").click();
  await buyer.getByText(/비밀번호가 일치하지 않습니다/).waitFor();
  if ((await buyer.locator('meta[name="stockconnect-environment"][content="local-only"]').count())>0) {
    await buyer.screenshot({path:"coverage/signup-validation.png",fullPage:true});
    await buyer.getByRole("link",{name:"비밀번호 재설정"}).click();
    await buyer.getByRole("button",{name:"재설정 메일 요청"}).waitFor();
    await buyer.screenshot({path:"coverage/reset.png",fullPage:true});
  }
  await visit(buyer, "/search?q=DEMO-6205");
  await buyer.waitForURL(/login\?next=/);
  await loginAgain();
  await buyer.waitForURL("**/search?q=DEMO-6205");
  await buyer
    .locator("a.result")
    .filter({ hasText: "DEMO-6205" })
    .first()
    .waitFor();
  console.log("filters, logout, signup validation and return path OK");
}
