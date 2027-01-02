"use client";

import { useState } from "react";
import { provinces, districts, regionDraft } from "@/lib/regions";

export default function RegionPicker({initial}:{initial:string}) {
  const [{province,district,legacy},setRegion]=useState(()=>regionDraft(initial));
  const options=districts(province);
  return <>
    <label>희망 시·도
      <select value={legacy ? "legacy" : province} onChange={e=>setRegion({province:e.target.value,district:""})}>
        {legacy && <option value="legacy">기존 지역 · {legacy}</option>}
        <option value="">전국</option>
        {provinces.map(p=><option key={p}>{p}</option>)}
      </select>
    </label>
    <label>희망 시·군·구
      <select disabled={!options.length} value={district} onChange={e=>setRegion({province,district:e.target.value})}>
        <option value="">{province ? "시·도 전체" : "전체"}</option>
        {options.map(d=><option key={d}>{d}</option>)}
      </select>
    </label>
    <input type="hidden" name="region" value={legacy || [province,district].filter(Boolean).join(" ") || "전국"} />
  </>;
}
