"use client";

import { useState } from "react";
import { describeSpecs, displayValue, parseSpecs, toSpecs, type SpecRow } from "@/lib/specs";

export default function SpecEditor({ initial, common, change }: {
  initial: Record<string,unknown>;
  common?: Record<string,unknown>;
  change: (spec: Record<string,unknown> | null)=>void;
}) {
  const [rows,setRows] = useState<SpecRow[]>(Object.entries(initial));
  const [source,setSource] = useState("");
  const [draft,setDraft] = useState("");
  const [checked,setChecked] = useState(true);
  const preview = toSpecs(rows,source);
  function update(next: SpecRow[]) {
    setRows(next);
    setChecked(false);
    change(null);
  }
  const field = "min-w-0 w-full rounded-lg border border-border px-3 py-2";
  return <fieldset className="min-w-0 space-y-3 md:col-span-2">
    <legend className="font-semibold">{common ? "자사 규격 메모 · 비공개" : "공통 규격 · 카탈로그에 공개"}</legend>
    {common && <>
      <p className="text-sm text-muted">공통 규격은 변경되지 않습니다. 다른 모델은 별도 품번으로 등록하세요.</p>
      {!rows.length && Object.keys(common).length>0 &&
        <button type="button" className="font-bold text-primary" onClick={()=>update(Object.entries(common))}>공통 규격을 메모로 복사해 수정</button>}
    </>}
    <label className="block text-sm">규격 메모 (선택)
      <textarea className={field} placeholder="내경 25mm, 외경 52mm, 재질 스테인리스"
        value={draft} maxLength={1500} onChange={e=>{setDraft(e.target.value);setChecked(false);change(null);}} />
    </label>
    <div className="flex flex-wrap gap-4 text-sm font-bold text-primary">
      <button type="button" disabled={!draft.trim()} className="disabled:text-muted" onClick={()=>{
        update([...rows,...parseSpecs(draft)]);
        setSource(source ? source+"\n"+draft : draft);
        setDraft("");
      }}>규격 변환</button>
      <button type="button" onClick={()=>update([...rows,["",""]])}>＋ 항목 추가</button>
    </div>
    {rows.map(([name,value],i)=><div key={i} className="grid grid-cols-[1fr_1.4fr_auto] gap-2">
      <input className={field} required placeholder="규격명" aria-label={"규격명 "+(i+1)} value={name}
        onChange={e=>update(rows.map((row,j)=>i===j?[e.target.value,value]:row))}/>
      <input className={field} required placeholder="규격값" aria-label={"규격값 "+(i+1)} value={displayValue(value)}
        onChange={e=>update(rows.map((row,j)=>i===j?[name,e.target.value]:row))}/>
      <button type="button" className="text-sm text-danger" onClick={()=>update(rows.filter((_,j)=>i!==j))}>제거</button>
    </div>)}
    {(rows.length>0 || !checked || source) && <div className="rounded-lg bg-background p-3 text-sm">
      <p className="whitespace-pre-line">저장 미리보기 · {describeSpecs(preview) || "항목 없음"}</p>
      {source && <details><summary>입력 원문도 함께 저장됩니다</summary><p className="whitespace-pre-line">{source}</p></details>}
      {draft.trim() ? <p className="text-primary">규격 변환을 눌러 입력 내용을 반영하세요.</p> :
        <label className="mt-3 flex items-center gap-2">
          <input type="checkbox" checked={checked} onChange={e=>{setChecked(e.target.checked);change(e.target.checked?preview:null);}}/>
          저장할 규격을 확인했습니다
        </label>}
    </div>}
  </fieldset>;
}
