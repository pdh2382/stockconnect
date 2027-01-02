import assert from "node:assert/strict";

const button = (root,name) => root.getByRole("button",{name,exact:true});
const fits = async p => assert.ok(await p.evaluate(() => {
  const dialog = document.querySelector("dialog[open]");
  return document.documentElement.scrollWidth <= innerWidth &&
    dialog.scrollWidth <= dialog.clientWidth && dialog.getBoundingClientRect().bottom <= innerHeight;
}));

export async function checkApproval(p,card) {
  const open = button(card,"승인");
  const dialog = p.getByRole("dialog");
  let requests = 0;
  const count = r => { if (r.url().endsWith("/rpc/market") && r.method()==="POST") requests++; };
  p.on("request",count);
  await open.click();
  await dialog.waitFor();
  await fits(p);
  assert.match(await dialog.innerText(),/DEMO-6205/);
  await p.screenshot({path:"coverage/approval.png"});
  assert.ok(await button(dialog,"취소").evaluate(b=>document.activeElement===b));
  await p.keyboard.press("Escape");
  await dialog.waitFor({state:"hidden"});
  assert.ok(await open.evaluate(b=>document.activeElement===b));
  assert.equal(requests,0);
  p.off("request",count);
}

export async function checkInventory(p,visit,errors) {
  const dialog = p.getByRole("dialog");
  const row = code => p.locator("tbody tr").filter({hasText:code});
  const metrics = async () => {
    await visit(p,"/dashboard");
    const values = await p.locator("main .tabular-nums").allTextContents();
    assert.equal(values.length,8);
    return values.map(Number);
  };
  const before = await metrics();
  assert.deepEqual(before,[7,51,1,0,1,0,3,0]);
  await p.setViewportSize({width:390,height:844});
  await visit(p,"/inventory");
  const spare = row("DEMO-SV-750W");
  await spare.getByRole("link",{name:"재고 수정"}).click();
  const numbers = p.locator('main input[type=number]');
  assert.equal(await numbers.nth(0).inputValue(),"15");
  assert.equal(await numbers.nth(1).inputValue(),"8");
  const stale = await p.context().newPage();
  await stale.goto(p.url());
  await button(stale,"변경사항 저장").waitFor();
  await numbers.nth(0).fill("7");
  assert.equal(await numbers.nth(1).getAttribute("max"),"7");
  assert.equal(await numbers.nth(1).evaluate(el=>el.checkValidity()),false);
  await numbers.nth(0).fill("16");
  await numbers.nth(2).fill("450000");
  await button(p,"변경사항 저장").click();
  await p.waitForURL("**/inventory");
  await spare.getByText("450,000원").waitFor();
  await p.getByRole("status").filter({hasText:"재고를 수정했습니다"}).waitFor();
  await button(stale,"변경사항 저장").click();
  await stale.getByRole("alert").filter({hasText:"재고가 변경"}).waitFor();
  assert.ok(await button(stale,"변경사항 저장").isDisabled());
  await button(stale,"최신 재고 다시 불러오기").click();
  await stale.waitForFunction(()=>document.querySelector('main input[type=number]')?.value==="16");
  await stale.close();
  let requests = 0;
  assert.ok(await button(spare,"재고 삭제").isDisabled());
  await button(spare,"보관").click();
  await button(dialog,"확인").click();
  await spare.waitFor({state:"detached"});
  await visit(p,"/inventory?view=archived");
  await spare.getByText("16개",{exact:true}).waitFor();
  await p.screenshot({path:"coverage/archived.png"});
  await button(spare,"복원").click();
  await button(dialog,"확인").click();
  await spare.waitFor({state:"detached"});
  await visit(p,"/inventory");
  await spare.getByRole("link",{name:"재고 수정"}).click();
  assert.equal(await numbers.nth(1).inputValue(),"0");
  await numbers.nth(0).fill("0");
  await button(p,"변경사항 저장").click();
  await p.waitForURL("**/inventory");
  const endpoint = "**/rest/v1/rpc/manage_inventory";
  const handler = async route => {
    requests++;
    await new Promise(resolve=>setTimeout(resolve,400));
    await route.fallback();
  };
  await p.route(endpoint,handler);
  const remove = button(spare,"재고 삭제");
  await remove.click();
  await dialog.waitFor();
  await fits(p);
  assert.match(await dialog.innerText(),/DEMO-SV-750W/);
  await p.screenshot({path:"coverage/delete.png"});
  await button(dialog,"취소").click();
  assert.equal(requests,0);
  await remove.click();
  await button(dialog,"확인").evaluate(b=>{ b.click(); b.click(); });
  await button(dialog,"처리 중…").waitFor();
  assert.ok(await button(dialog,"취소").isDisabled());
  await p.keyboard.press("Escape");
  assert.ok(await dialog.isVisible());
  await spare.waitFor({state:"detached"});
  assert.equal(requests,1);
  await p.getByRole("status").filter({hasText:"재고를 삭제했습니다"}).waitFor();
  await p.unroute(endpoint,handler);
  assert.deepEqual(errors,[]);
  assert.ok(await button(row("DEMO-6205"),"재고 삭제").isDisabled());
  assert.ok(await button(row("DEMO-6205"),"보관").isDisabled());
  const after = await metrics();
  assert.deepEqual(after,[6,43,1,0,1,0,2,0]);
  await p.setViewportSize({width:1366,height:900});
  console.log("mobile edit, delete, cancellation, double click, protected history and dashboard OK");
}
