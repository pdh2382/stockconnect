import test from "node:test";
import assert from "node:assert/strict";
import { parseSpecs, toSpecs, describeSpecs } from "../src/lib/specs.ts";
import { signupMessage } from "../src/lib/signup.ts";
import { supplyOptions } from "../src/lib/supply.ts";

test("free form, units, unknowns and repeated keys survive review",()=>{
  const input="내경 25mm, 외경: 52mm, 폭 15mm, 재질 스테인리스\nInner diameter: 25 mm; 폭 16mm, DIN";
  const rows=parseSpecs(input);
  assert.equal(rows[4][1],"25 mm");
  assert.equal(rows[3][1],"스테인리스");
  rows[0][1]="26mm";
  const saved=toSpecs(rows,input);
  assert.equal(saved.내경,"26mm");
  assert.equal(saved["폭 (2)"],"16mm");
  assert.equal(saved.메모,"DIN");
  assert.equal(saved["입력 원문"],input);
  assert.match(describeSpecs({legacy:[1,{width:12}]}),/width 12/);
});
test("ambiguous signup results never assert membership",()=>{
  for(const code of ["email_exists","user_already_exists","unknown",undefined]) {
    const msg=signupMessage(code?{code}:undefined);
    assert.match(msg,/로그인.*재설정/);
    assert.doesNotMatch(msg,/가입된 계정입니다/);
  }
  for (const [code,msg] of Object.entries({weak_password:"보안",signup_disabled:"중지",
    email_not_confirmed:"인증",email_address_invalid:"주소",over_email_send_rate_limit:"잠시"}))
    assert.ok(signupMessage({code}).includes(msg));
  assert.match(signupMessage({status:503}),/서버/);
});
test("catalog identity outranks maker and textual alternatives",()=>{
  const base={code:"X",maker:"M",qty:1,buy:true,sale:1};
  const options=supplyOptions({...base,kind:"buy",part_id:"p"},[
    {...base,maker:"N"}, {...base,part_id:"other"}, {...base,part_id:"p"}, {...base,archived:true}
  ]);
  assert.deepEqual(options.map(x=>[x.exact,x.sameMaker]),[[true,true],[false,true],[false,false]]);
});

import {provinces,districts,regionDraft} from "../src/lib/regions.ts";
test("regional hierarchy, province aliases and legacy text",()=>{
  assert.equal(provinces.length,16);
  assert.equal(provinces.flatMap(districts).filter(d=>!d.includes(" ")).length,229);
  for(const p of provinces) {
    const list=districts(p);
    assert.equal(new Set(list).size,list.length);
    for(const d of list) assert.deepEqual(regionDraft(p+" "+d),{province:p,district:d});
  }
  assert.equal(regionDraft("경기").province,"경기도");
  assert.equal(regionDraft("광주광역시 북구").legacy,"광주광역시 북구");
  assert.equal(regionDraft("서울 근교 협의").legacy,"서울 근교 협의");
});
