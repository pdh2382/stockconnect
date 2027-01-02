"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { won } from "@/lib/pricing";

type Range = { count:number; min:number; max:number };
export function usePrices(part?: string) {
  const [prices,set] = useState<Record<"sale"|"rent",Range> | null>();
  useEffect(()=>{
    if (!part) return;
    let active = true;
    async function load() {
      try {
        const {data,error} = await createClient().rpc("price_reference",{p_part:part});
        if (active) set(error ? null : data);
      } catch { if (active) set(null); }
    }
    void load();
    return ()=>{ active=false; };
  },[part]);
  return prices;
}
export function PriceHint({prices,mode,apply}: {
  prices:ReturnType<typeof usePrices>; mode:"sale"|"rent"; apply:(price:string)=>void;
}) {
  const range=prices?.[mode];
  return <div className="rounded-lg bg-blue-50 p-3 text-sm text-secondary">
    {prices===null ? "참고 가격을 조회하지 못했습니다." : !range ? "가격 조회 중…" :
      !range.count ? "비교 가능한 다른 기업의 등록가격이 없습니다." :
      <>
        <p><strong>{mode==="rent" ? "개당 하루 대여" : "개당 판매"} 최저 {won(range.min)}</strong> · {won(range.min)} ~ {won(range.max)} · {range.count}건</p>
        <p>동일 부품의 현재 거래 가능한 타사 등록가입니다. 실제 체결가와 다를 수 있습니다.</p>
        <button type="button" className="mt-2 font-bold text-primary" onClick={()=>apply(String(range.min))}>최저 등록가 입력</button>
      </>}
  </div>;
}
