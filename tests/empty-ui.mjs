import assert from "node:assert/strict";
const button=(p,name)=>p.getByRole("button",{name,exact:true});
async function shot(p,name) {
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);
  await p.screenshot({path:"coverage/"+name+".png",fullPage:true});
}
async function confirm(p,root,label) {
  await button(root,label).click();
  const dialog=p.getByRole("dialog");
  await button(dialog,"확인").click();
  await dialog.waitFor({state:"hidden"});
}

export async function checkEmpty(supplier,buyer,visit){
  for (const [i,p] of [supplier,buyer].entries()) {
    const name=i?"로컬 구매사":"로컬 공급사";
    await p.locator("#name").fill(name);
    await p.locator("#business_number").fill("888888888"+i);
    await p.locator("#region").selectOption("경기");
    await shot(p,"company"+i);
    await button(p,"기업 등록 완료").click();
    await p.waitForURL("**/company");
    await p.getByText(name,{exact:true}).first().waitFor();
  }
  await visit(supplier,"/inventory/new");
  await supplier.getByText("검색 결과가 없습니다.").waitFor();
  await supplier.getByText(/신규 등록하기/).click();
  const form=supplier.locator("main form");
  for (const [label,value] of [["부품명","시험 베어링"],["제조사","로컬제조"],["부품번호","NEW-52"]])
    await form.getByLabel(new RegExp(label)).fill(value);
  await form.locator("select").selectOption("베어링");
  await form.getByLabel(/규격 메모/).fill("내경 25mm, 외경 52mm, 폭 15mm, 재질 스테인리스");
  await button(form,"규격 변환").click();
  await form.getByLabel("규격값 3").fill("16mm");
  await form.getByLabel("저장할 규격을 확인했습니다").check();
  const numbers=form.locator('input[type="number"]');
  for(const [total,avail,valid] of [[10,10,true],[10,11,false],[0,1,false],[0,0,true],[10,-1,false],[10,1.5,false]]) {
    await numbers.nth(0).fill(String(total));
    await numbers.nth(1).fill(String(avail));
    assert.equal(await numbers.nth(1).evaluate(el=>el.checkValidity()),valid);
  }
  await numbers.nth(0).fill("10");
  await numbers.nth(1).fill("10");
  await form.getByLabel("판매 가능").check();
  await form.getByLabel("대여 가능").check();
  await numbers.nth(2).fill("13000");
  await numbers.nth(3).fill("250");
  await shot(supplier,"specifications");
  await button(form,"재고 등록하기").click();
  await supplier.waitForURL("**/inventory");
  await visit(buyer,"/inventory/new");
  await buyer.getByText("시험 베어링",{exact:true}).waitFor();
  await shot(buyer,"catalog");
  await buyer.getByLabel("부품 검색어").fill("로컬제조");
  await buyer.getByLabel("카테고리 필터").fill("베어링");
  await button(buyer,"검색").click();
  await buyer.getByText("시험 베어링",{exact:true}).click();
  await buyer.getByText(/공통 규격 · .*16mm/).waitFor();
  await buyer.getByLabel("판매 가능").check();
  await buyer.getByLabel("대여 가능").check();
  await buyer.getByText(/판매 최저 13,000원/).waitFor();
  await buyer.getByText(/대여 최저 250원/).waitFor();
  await shot(buyer,"prices");
  await visit(buyer,"/requests?compose=1");
  await button(buyer,"공통 부품 선택").click();
  await buyer.getByText("시험 베어링",{exact:true}).click();
  const request=buyer.locator("form.fields");
  assert.equal(await request.locator("[name=code]").inputValue(),"NEW-52");
  assert.equal(await request.locator("[name=maker]").inputValue(),"로컬제조");
  const day=n=>new Date(Date.now()+86400000*n).toISOString().slice(0,10);
  for(const [name,value] of Object.entries({title:"시험 긴급 요청",qty:"3",deadline:day(4),note:"시험용"}))
    await request.locator("[name="+name+"]").fill(value);
  const province=request.getByLabel("희망 시·도"), district=request.getByLabel("희망 시·군·구");
  const region=request.locator("[name=region]");
  assert.equal(await region.inputValue(),"전국");
  for(const width of [390,1366]) {
    await buyer.setViewportSize({width,height:844});
    await province.selectOption("경기도");
    await district.selectOption("화성시 동탄구");
    assert.equal(await region.inputValue(),"경기도 화성시 동탄구");
    await province.selectOption("인천광역시");
    assert.equal(await region.inputValue(),"인천광역시");
    assert.equal(await district.inputValue(),"");
    await district.selectOption("검단구");
    await shot(buyer,"region"+width);
    await province.selectOption("");
    assert.equal(await region.inputValue(),"전국");
    assert.ok(await district.isDisabled());
  }
  await province.selectOption("경기도");
  await district.selectOption("수원시 영통구");
  await shot(buyer,"urgent");
  await button(request,"긴급 요청 등록").click();
  await buyer.waitForURL("**/requests?view=mine");
  await visit(supplier,"/requests?view=match");
  const card=p=>p.locator("article").filter({hasText:"시험 긴급 요청"});
  await card(supplier).getByText(/공통 부품 일치 ·/).first().waitFor();
  await card(supplier).locator("summary").click();
  await card(supplier).locator("select").selectOption({index:1});
  await card(supplier).locator("[name=qty]").fill("3");
  await card(supplier).locator("[name=delivery]").fill(day(1));
  await card(supplier).locator("textarea").fill("출고 가능");
  await confirm(supplier,card(supplier),"공급 제안 등록");
  await buyer.reload();
  await confirm(buyer,card(buyer),"수락");
  await buyer.waitForURL("**/transactions");
  await confirm(buyer,buyer.locator("article"),"인수 확인");
  await buyer.getByText(/입고 완료/).waitFor();
  for (const [p,expected] of [[buyer,["3개","0개","-","-"]],[supplier,["7개","7개","13,000원","250원"]]]) {
    await visit(p,"/inventory");
    assert.deepEqual((await p.locator("tbody td").allTextContents()).slice(1,5),expected);
  }
  await confirm(buyer,buyer.locator("tbody"),"보관");
  await visit(buyer,"/inventory?view=archived");
  await confirm(buyer,buyer.locator("tbody"),"복원");
  await visit(buyer,"/inventory");
  await buyer.getByRole("link",{name:"재고 수정"}).click();
  await buyer.locator("[name=quantity]").fill("0");
  await button(buyer,"변경사항 저장").click();
  await buyer.waitForURL("**/inventory");
  await confirm(buyer,buyer.locator("tbody"),"보관");
  await visit(buyer,"/inventory?view=archived");
  await button(buyer.locator("tbody"),"재고 삭제").click();
  const dialog=buyer.getByRole("dialog");
  for(const value of ["시험 베어링","NEW-52","전체 0개","삭제 가능","과거 거래 기록"]) assert.ok((await dialog.innerText()).includes(value));
  await shot(buyer,"history-delete");
  await button(dialog,"확인").click();
  await buyer.getByText(/보관한 재고가 여기에/).waitFor();
  await visit(buyer,"/inventory");
  await buyer.getByText(/보유하고 있는 예비부품/).waitFor();
  await visit(buyer,"/transactions");
  await buyer.getByText(/입고 완료/).waitFor();
  console.log("empty companies, catalog, edited specifications, pricing, linked urgent receipt 7/3 and archive OK");
}
