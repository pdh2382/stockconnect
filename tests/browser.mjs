import { chromium } from "playwright-core";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as pause } from "node:timers/promises";
const isolated = process.argv.includes("--isolated");
const empty = process.argv.includes("--empty");
if (empty && !isolated) throw Error("빈 데이터 모드는 격리 환경에서만 실행하세요.");
const headed = isolated && process.argv.includes("--headed");
const demo = process.argv.includes("--demo"),
  smoke = process.argv.includes("--smoke");
const manual = process.argv.includes("--manual");
let input = "";
if (!isolated && !manual && !process.argv.includes("--public")) {
  for await (const chunk of process.stdin) input += chunk;
}
const publicOnly = process.argv.includes("--public");
const automation = isolated && !demo;
const port = automation ? "3478" : "3477";
const host = "http://127.0.0.1:"+port;
let browser, server, local;
try {
  if (isolated) {
    const { localDatabase } = await import("./local-db.mjs");
    local = await localDatabase(host,empty);
    assert.match(local.url,/^http:\/\/127\.0\.0\.1:\d+$/);
  }
  const accounts = local?.accounts ?? (publicOnly ? [] : manual ? [null, null] : JSON.parse(input));
  const env = isolated ? {
    ...process.env, NEXT_PUBLIC_SUPABASE_URL: local.url, NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-only",
  } : process.env;
  const next = "node_modules/next/dist/bin/next";
  const dir = automation ? "coverage/qa-app" : "coverage/local-app";
  if (isolated) {
    const {cpSync, mkdirSync, readFileSync, writeFileSync, readdirSync, existsSync} = await import("node:fs");
    mkdirSync(dir,{recursive:true});
    for (const file of ["src","public","tsconfig.json","package.json"])
      cpSync(file,dir+"/"+file,{recursive:true});
    for (const file of readdirSync(dir+"/src",{recursive:true})) {
      if (!existsSync("src/"+file)) throw Error("이전 격리 빌드에만 있는 파일이 있습니다. "+dir+" 폴더를 별도 보관한 뒤 재실행하세요.");
    }
    writeFileSync(dir+"/next.config.ts",readFileSync("next.config.ts","utf8")
      .replace("turbopack: {","turbopack: { root: "+JSON.stringify(process.cwd())+","));
    const build = spawn(process.execPath,[next,"build",dir],{env,stdio:"inherit"});
    assert.equal(await new Promise(resolve=>build.once("exit",resolve)),0);
  }
  server = spawn(process.execPath,
    [next,"start",...(isolated ? [dir] : []),"--hostname","127.0.0.1","-p",port],
    {env,stdio:["ignore","pipe",isolated ? "inherit" : "ignore"]});
  await new Promise((resolve, reject) => {
    server.stdout.on("data", (chunk) => {
      if (/ready/i.test(chunk.toString())) resolve();
    });
    server.once("exit", () => reject(Error("Start failed")));
    setTimeout(() => reject(Error("Startup timed out")), 12000).unref();
  });
  browser = await chromium.launch({ channel: "chrome", headless: !demo && !manual && !headed });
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
  const errors = [];
  const visit = async (p, path) => {
    console.log("visit", path);
    await p.goto(host + path, { waitUntil: "commit" });
    if (path !== "/search")
      await p.locator("main h1,main form,main article").first().waitFor();
    await pause(650);
    if (isolated && !demo) assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),path);
  };
  for (const [i, account] of accounts.entries()) {
    const context = await browser.newContext({
      viewport: demo ? null : { width: i ? 390 : 1366, height: 900 },
    });
    const p = await context.newPage();
    if (demo || manual || headed) {
      // Playwright emulates focus even in background windows. Send only a refresh
      // signal after successful writes. Never forward business or session data.
      p.on("response", async response => {
        const url = new URL(response.url());
        if (!response.ok() || response.request().method() !== "POST" ||
            !/^\/rest\/v1\/rpc\/(market|save_inventory|manage_inventory|update_inventory_checked|register_inventory)$/.test(url.pathname)) return;
        for (const other of pages) {
          if (other === p || other.isClosed() || new URL(other.url()).origin !== host) continue;
          try {
            await other.evaluate(() => window.dispatchEvent(new Event("stockconnect:refresh")));
          } catch {
            if (!other.isClosed()) console.warn("시연 창 갱신 신호를 전달하지 못했습니다.");
          }
        }
      });
    }
    if (isolated) await context.route("**/*",route => {
      const origin = new URL(route.request().url()).origin;
      return origin === host || origin === local.url ? route.continue() : route.abort();
    });
    p.setDefaultTimeout(25000);
    p.setDefaultNavigationTimeout(55000);
    p.on("pageerror", (err) => console.log("browser error", err.name));
    if (isolated && !demo) {
      p.on("pageerror",err=>errors.push(err.name));
      p.on("console",msg=>{
        if (msg.type()==="error") errors.push(msg.text().slice(0,100));
      });
    }
    const loginStart = Date.now();
    await visit(p, "/");
    if (isolated) await p.locator('meta[name="stockconnect-environment"][content="local-only"]').waitFor({state:"attached"});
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
    if (empty) {
      await p.waitForURL("**/onboarding");
      await p.locator("#business_number").waitFor();
      pages.push(p);
      continue;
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
  if (empty) {
    console.log("빈 실습 준비 완료 · 각각 가상 기업을 등록하세요.");
    if (demo) await Promise.all(pages.map(p=>p.waitForEvent("close",{timeout:0})));
    else await (await import("./empty-ui.mjs")).checkEmpty(supplier,buyer,visit);
  } else if (manual && !process.argv.includes("--trade-demo")) {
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
    if (isolated) {
      await (await import("./local-ui.mjs")).checkInventory(supplier,visit,errors);
    }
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
    const submit = async (p, loc, review = true) => {
      const response = p.waitForResponse(
        (r) =>
          r.url().endsWith("/rpc/market") && r.request().method() === "POST",
      );
      await loc.click();
      if (review) await btn(p.getByRole("dialog"), "확인").click();
      const res = await response;
      if (!res.ok())
        throw Error(
          "Market RPC " + res.status() + " " + (await res.json()).code,
        );
      await pause(650);
    };
    const stamp = "테스트 " + Date.now();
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
      await submit(buyer, form.locator("button"), false);
      await buyer.waitForURL("**/transactions");
      const out = buyer.locator("article").filter({ hasText: note });
      await out.getByText("요청 대기").waitFor();
      console.log("request ms", Date.now() - started);
      const approvalStart = Date.now();
      if (headed) {
        await buyer.bringToFront();
        await supplier.bringToFront();

      }
      await visit(supplier, "/transactions?tab=received");
      const incoming = supplier.locator("article").filter({ hasText: note });
      const dealId = await incoming.getAttribute("id");
      const task = supplier.locator('a[href="/transactions#' + dealId + '"]');
      if (manual) {
        await visit(supplier, "/dashboard");
        await task.filter({ hasText: "받은 요청 검토" }).waitFor();
        await visit(supplier, "/transactions?tab=received");
      }
      if (isolated) {
        await (await import("./local-ui.mjs")).checkApproval(supplier,incoming);
      }
      await submit(supplier, btn(incoming, "승인"));
      console.log("approve ms", Date.now() - approvalStart);
      if (manual) {
        const actor = rental ? supplier : buyer;
        await visit(actor, "/dashboard");
        await actor.locator('a[href="/transactions#' + dealId + '"]').filter({hasText:rental?"반납 확인":"입고 대기"}).waitFor();
        if (!rental) await visit(buyer,"/transactions");
        await buyer.bringToFront();
      } else if (headed) {
        await buyer.bringToFront();

      } else if (isolated) {
        await buyer.evaluate(()=>window.dispatchEvent(new Event("focus")));
      } else await buyer.reload({ waitUntil: "domcontentloaded" });
      await out
        .getByText(rental ? "대여 승인" : "입고 대기", { exact: true })
        .waitFor();
      assert.deepEqual(await stock(), [
        initial[0] - 1,
        initial[1] - (rental ? 2 : 1),
      ]);
      await visit(supplier, "/transactions");
      if (rental) await submit(supplier,btn(incoming,"반납 확인"));
      else {
        assert.equal(await btn(incoming,"인수 확인").count(),0);
        if (isolated) await buyer.screenshot({path:"coverage/receipt.png"});
        await submit(buyer,btn(out,"인수 확인"));
      }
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
      maker: isolated ? "온결모션" : "[시연] 온결모션",

      deadline: day(3),
      note: "설비 보수용",
    }))
      await req.locator("[name=" + name + "]").fill(value);
    await req.getByLabel("희망 시·도").selectOption("경기도");
    if (isolated) await req.locator("[name=requested_specs]").fill("내경 25mm");
    await submit(buyer, btn(req, "긴급 요청 등록"), false);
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
    await offer.locator("textarea").fill("출고 가능");
    await submit(supplier, btn(offer, "공급 제안 등록"));
    console.log("offer ms", Date.now() - supplyStart);
    if (isolated) {
      await visit(supplier,"/requests");
      await offer.locator("summary").click();
      const other = await offer.locator("option").filter({hasText:"DEMO-PR18"}).getAttribute("value");
      await offer.locator("select").selectOption(other);
      await offer.locator("[name=price]").fill("13000");
      await offer.locator("[name=delivery]").fill(day(2));
      await offer.locator("textarea").fill("대체품 제안");
      await submit(supplier,btn(offer,"공급 제안 등록"));
    }
    await buyer.reload();
    if (isolated) {
      const best = card(buyer).locator("section").filter({hasText:"DEMO-6205"});
      await best.getByText("최저 단가").waitFor();
      await best.getByText("가장 빠른 공급일").waitFor();
      const alternative = card(buyer).locator("section").filter({hasText:"대체품 제안"});
      await submit(buyer,btn(alternative,"거절"));
      await alternative.locator(".pill.rejected").waitFor();
    }
    await submit(buyer, btn(card(buyer), "수락"));
    await buyer.waitForURL("**/transactions");
    await buyer
      .locator("article")
      .filter({ hasText: stamp + " ·" })
      .getByText("입고 대기", { exact: true })
      .waitFor();
    assert.deepEqual(
      await stock(),
      initial.map((n) => n - 2),
    );
    console.log("C offer acceptance OK");
    if (isolated) {
      await submit(buyer,btn(buyer.locator("article").filter({hasText:stamp+" ·"}),"인수 확인"));
      await visit(buyer,"/inventory");
      const received=buyer.locator("tbody tr").filter({hasText:"DEMO-6205"});
      assert.deepEqual((await received.locator("td").allTextContents()).slice(1,5),["2개","0개","-","-"]);
      for (const [p,expected] of [[supplier,[6,41,1,0,1,0,2,3]],[buyer,[8,52,1,0,0,1,0,3]]]) {
        await visit(p,"/dashboard");
        assert.deepEqual((await p.locator("main .tabular-nums").allTextContents()).map(Number),expected);
      }
      await visit(supplier,"/transactions?tab=received");
      const waiting = supplier.locator("article").filter({hasText:"예비 부품 구매"}).filter({hasText:"요청 대기"});
      await submit(supplier,btn(waiting,"거절"));
      await supplier.locator("article").filter({hasText:"예비 부품 구매"}).locator(".pill.rejected").waitFor();
      await find();
      await buyer.locator("form.fields textarea").fill("취소 검증");
      await submit(buyer,buyer.locator("form.fields button"),false);
      const cancel = buyer.locator("article").filter({hasText:"취소 검증"});
      await submit(buyer,btn(cancel,"요청 취소"));
      await cancel.locator(".pill.cancelled").waitFor();

    }
  }
  if (isolated && !demo) {
    assert.deepEqual(errors,[]);
    console.log("no unexpected browser errors");
  }
  }
} catch (e) {
  console.error(
    isolated ? e.message.slice(0,600) : e.message.split("\n")[0],
    e.stack
      .split("\n")
      .filter((s) => s.includes("browser.mjs:") || s.includes("qa.mjs:") || s.includes("local-ui.mjs:") || s.includes("empty-ui.mjs:"))
      .slice(0, 2),
  );
  process.exitCode = 1;
} finally {
  await browser?.close();
  server?.kill();
  await local?.close();
}
