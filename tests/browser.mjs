import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
const demo = process.argv.includes("--demo"),
  smoke = process.argv.includes("--smoke");
const manual = process.argv.includes("--manual");
let input = "";
if (!manual && !process.argv.includes("--public")) {
  for await (const chunk of process.stdin) input += chunk;
}
const publicOnly = process.argv.includes("--public");
const accounts = publicOnly ? [] : manual ? [null, null] : JSON.parse(input);
const host = "http://127.0.0.1:3477";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "-p",
    "3477",
  ],
  { stdio: ["ignore", "pipe", "ignore"] },
);
let browser;
try {
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (chunk) => {
      if (/ready/i.test(chunk.toString())) resolve();
    });
    server.once("exit", () => reject(Error("Start failed")));
    setTimeout(() => reject(Error("Startup timed out")), 12000).unref();
  });
  browser = await chromium.launch({ channel: "chrome", headless: !demo && !manual });
  if (publicOnly) {
    const page = await browser.newPage();
    for (const width of [390, 1366]) {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/login", "/signup"]) {
        await page.goto(host + path);
        await page.locator("main h1").waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        const name = path.slice(1) || "landing";
        await page.screenshot({ path: "coverage/qa/release/"+name+width+".png", fullPage: true });
        console.log(name, width);
      }
    }
    for (const path of ["/dashboard", "/company", "/inventory", "/inventory/new",
      "/inventory/00000000-0000-0000-0000-000000000001/edit", "/requests", "/transactions",
      "/search/00000000-0000-0000-0000-000000000001", "/search?q=DEMO-6205"]) {
      await page.goto(host + path);
      await page.waitForURL(url => url.pathname === "/login");
      await page.locator("input[type=email]").waitFor();
      if (path.includes("?")) assert.equal(new URL(page.url()).searchParams.get("next")?.startsWith(path), true);
      console.log("protected", path);
    }
  } else {
  const pages = [];
  const visit = async (p, path) => {
    console.log("visit", path);
    await p.goto(host + path, { waitUntil: "commit" });
    if (path !== "/search")
      await p.locator("main h1,main form,main article").first().waitFor();
    await pause(650);
  };
  for (const [i, account] of accounts.entries()) {
    const p = await browser.newPage({
      viewport: demo ? null : { width: i ? 390 : 1366, height: 900 },
    });
    p.setDefaultTimeout(25000);
    p.setDefaultNavigationTimeout(55000);
    if (!demo) p.on("dialog", (d) => d.accept());
    p.on("pageerror", (err) => console.log("browser error", err.name));
    const loginStart = Date.now();
    await visit(p, "/");
    assert.ok(await p.locator("main h1").isVisible());
    await visit(p, "/search");
    await p.waitForURL("**/login");
    if (manual) {
      await p.locator("input[type=email]").waitFor();
      await p.locator("main h1").evaluate((el, label) => el.prepend(label), i ? "온결모션 · " : "해솔정밀 · ");
    } else {
      await p.locator("input[type=email]").fill(account.email);
      await p.locator("input[type=password]").fill(account.pass);
      await p.locator("form button[type=submit]").click();
    }
    await p.waitForURL("**/company", { timeout: manual ? 300000 : 55000 });
    await p
      .getByText(i ? "온결모션" : "해솔정밀", { exact: false })
      .first()
      .waitFor();
    pages.push(p);
    if (manual) await p.getByRole("heading", { name: i ? "[시연] 온결모션" : "[시연] 해솔정밀", exact: true }).waitFor();
    console.log("authenticated", i + 1, Date.now() - loginStart);
  }
  const [supplier, buyer] = pages;
  if (manual) {
    await (await import("./qa.mjs")).inspect({ buyer, supplier, visit });
  }
  if (manual && !process.argv.includes("--trade-demo")) {
    console.log("Read-only inspection complete");
  } else if (process.argv.includes("--qa")) {
    await (
      await import("./qa.mjs")
    ).inspect({
      buyer,
      supplier,
      visit,
      loginAgain: async () => {
        await buyer.locator("input[type=email]").fill(accounts[1].email);
        await buyer.locator("input[type=password]").fill(accounts[1].pass);
        await buyer.locator("form button[type=submit]").click();
      },
    });
  } else if (demo || smoke) {
    await visit(supplier, "/inventory");
    await visit(buyer, "/search?q=DEMO-6205");
    await buyer.locator("a.result").first().waitFor();
    console.log("시연 준비 완료 · 해솔정밀 공급 / 온결모션 구매");
    if (demo)
      await Promise.all(
        pages.map((p) => p.waitForEvent("close", { timeout: 0 })),
      );
  } else {
    const find = async () => {
      await visit(buyer, "/");
      await buyer.locator("main input[name=q]").fill("DEMO-6205");
      await buyer.locator("main form button").click();
      await buyer.locator("a.result").nth(1).waitFor();
      await buyer.locator("[name=region]").fill("경기");
      await buyer.locator("main form button").click();
      await buyer.waitForURL(/region=.+&kind=/);
      const link = buyer
        .locator("a.result")
        .filter({ hasText: "해솔정밀" })
        .first();
      await link.waitFor();
      assert.equal(
        await buyer.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        true,
      );
      await link.click();
      await buyer.locator("[name=qty]").waitFor();
    };
    const stock = async () => {
      await visit(supplier, "/inventory?q=DEMO-6205");
      const row = supplier
        .locator("tbody tr")
        .filter({ hasText: "DEMO-6205" })
        .first();
      await row.waitFor();
      return (await row.locator("td").allTextContents())
        .slice(1, 3)
        .map((x) => parseInt(x, 10));
    };
    const submit = async (p, loc) => {
      const response = p.waitForResponse(
        (r) =>
          r.url().endsWith("/rpc/market") && r.request().method() === "POST",
      );
      await loc.click();
      const res = await response;
      if (!res.ok())
        throw Error(
          "Market RPC " + res.status() + " " + (await res.json()).code,
        );
      await pause(650);
    };
    const stamp = "[시연] 테스트 " + Date.now();
    const day = (offset) =>
      new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);
    const btn = (root, name) => root.getByRole("button", { name, exact: true });
    const initial = await stock();
    console.log("stock", initial);
    assert.ok(initial[1] >= 2);
    console.log(stamp);
    for (const rental of [false, true]) {
      const started = Date.now();
      const note = stamp + (rental ? " 대여" : " 구매");
      await find();
      const form = buyer.locator("form.fields");
      if (rental) {
        await form.locator("select").selectOption("rent");
        await form.locator("[name=starts]").fill(day(1));
        await form.locator("[name=ends]").fill(day(2));
      }
      await form.locator("textarea").fill(note);
      await submit(buyer, form.locator("button"));
      await buyer.waitForURL("**/transactions");
      const out = buyer.locator("article").filter({ hasText: note });
      await out.getByText("요청 대기").waitFor();
      console.log("request ms", Date.now() - started);
      const approvalStart = Date.now();
      await visit(supplier, "/transactions?tab=received");
      const incoming = supplier.locator("article").filter({ hasText: note });
      const dealId = await incoming.getAttribute("id");
      const task = supplier.locator('a[href="/transactions#' + dealId + '"]');
      if (manual) {
        await visit(supplier, "/dashboard");
        await task.filter({ hasText: "받은 요청 검토" }).waitFor();
        await visit(supplier, "/transactions?tab=received");
      }
      await submit(supplier, btn(incoming, "승인"));
      console.log("approve ms", Date.now() - approvalStart);
      if (manual) {
        await visit(supplier, "/dashboard");
        await task.filter({ hasText: rental ? "반납 확인" : "인도 후 거래 완료 확인" }).waitFor();
        await buyer.bringToFront();
      } else await buyer.reload({ waitUntil: "domcontentloaded" });
      await out
        .getByText(rental ? "대여 승인" : "승인", { exact: true })
        .waitFor();
      assert.deepEqual(await stock(), [
        initial[0] - 1,
        initial[1] - (rental ? 2 : 1),
      ]);
      await visit(supplier, "/transactions");
      await submit(supplier, btn(incoming, rental ? "반납 확인" : "거래 완료"));
      assert.deepEqual(
        await stock(),
        initial.map((n) => n - 1),
      );
      await buyer.reload();
      await out
        .getByText(rental ? "반납 완료" : "완료", { exact: true })
        .waitFor();
      console.log(rental ? "B return OK" : "A purchase OK");
    }
    const requested = Date.now();
    await visit(buyer, "/search?q=DEMO-6205-2RS&region=제주");
    await buyer.getByText("긴급 조달 요청하기", { exact: false }).click();
    await buyer.locator("[name=deadline]").waitFor();
    assert.equal(
      await buyer.locator("[name=code]").inputValue(),
      "DEMO-6205-2RS",
    );
    const req = buyer.locator("form.fields").first();
    for (const [name, value] of Object.entries({
      title: stamp,
      part: "베어링",
      code: "DEMO-6205-2RS",
      maker: "[시연] 온결모션",
      region: "경기",
      deadline: day(3),
      note: "[시연] 설비 보수용",
    }))
      await req.locator("[name=" + name + "]").fill(value);
    await submit(buyer, btn(req, "긴급 요청 등록"));
    console.log("urgent ms", Date.now() - requested);
    const supplyStart = Date.now();
    await visit(supplier, "/requests?view=match");
    const card = (p) => p.locator("article").filter({ hasText: stamp });
    await card(supplier).locator("summary").click();
    const offer = card(supplier);
    const id = await offer
      .locator("option")
      .filter({ hasText: "DEMO-6205" })
      .getAttribute("value");
    await offer.locator("select").selectOption(id);
    assert.equal(await offer.locator("[name=price]").inputValue(), "12500");
    await offer.locator("[name=price]").fill("12000");
    await offer.locator("[name=delivery]").fill(day(1));
    await offer.locator("textarea").fill("[시연] 출고 가능");
    await submit(supplier, btn(offer, "공급 제안 등록"));
    console.log("offer ms", Date.now() - supplyStart);
    await buyer.reload();
    await submit(buyer, btn(card(buyer), "수락"));
    await buyer.waitForURL("**/transactions");
    await buyer
      .locator("article")
      .filter({ hasText: stamp + " ·" })
      .getByText("승인", { exact: true })
      .waitFor();
    assert.deepEqual(
      await stock(),
      initial.map((n) => n - 2),
    );
    console.log("C offer acceptance OK");
  }
  }
} catch (e) {
  console.error(
    e.message.split("\n")[0],
    e.stack
      .split("\n")
      .filter((s) => s.includes("browser.mjs:") || s.includes("qa.mjs:"))
      .slice(0, 2),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  server.kill();
}
