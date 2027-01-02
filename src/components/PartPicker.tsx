"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { Part } from "./InventoryDetailsForm";
import { describeSpecs } from "@/lib/specs";

export default function PartPicker({ select, create }: {
  select: (part: Part) => void;
  create?: () => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState({ q:"", category:"", offset:0 });
  const [rows, setRows] = useState<Part[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  function load(next = 0) {
    setBusy(true);
    setError(false);
    setPage(next ? { ...page, offset:next } : { q:query.trim(), category:category.trim(), offset:0 });
  }
  useEffect(() => {
    let active = true;
    async function search() {
      try {
        const { data, error } = await createClient().rpc("search_catalog", {
          p_query:page.q, p_category:page.category, p_offset:page.offset,
        });
        if (error) throw error;
        if (active) setRows(data);
      } catch {
        if (active) setError(true);
      } finally {
        if (active) setBusy(false);
      }
    }
    void search();
    return () => { active = false; };
  }, [page]);

  return <section className="rounded-xl border border-border bg-surface p-4 sm:p-6">
    <h2 className="text-xl font-bold">공통 부품 카탈로그</h2>
    <form className="my-4 grid gap-2 sm:grid-cols-[2fr_1fr_auto]" onSubmit={e=>{e.preventDefault();load();}}>
      <input aria-label="부품 검색어" placeholder="부품명, 품번, 제조사" className="min-w-0 rounded-lg border border-border p-3"
        value={query} maxLength={150} onChange={e=>setQuery(e.target.value)} />
      <input aria-label="카테고리 필터" placeholder="카테고리" className="min-w-0 rounded-lg border border-border p-3"
        value={category} maxLength={100} onChange={e=>setCategory(e.target.value)} />
      <button disabled={busy} className="rounded-lg bg-primary px-5 py-3 text-white">검색</button>
    </form>
    {busy ? <p role="status">검색 중…</p> : error ?
      <p role="alert" className="text-danger">카탈로그를 불러오지 못했습니다. 연결 및 DB 업데이트를 확인하세요.</p> :
      <>
        <p className="text-sm text-muted">{page.q || page.category ? "검색 결과" : "최근 등록 부품"} · {page.offset/8+1}페이지</p>
        {!rows.length && <p className="py-4">검색 결과가 없습니다.</p>}
        <div className="my-3 grid gap-3 sm:grid-cols-2">
          {rows.slice(0,8).map(p=><button key={p.id} type="button" onClick={()=>select(p)}
            className="min-w-0 rounded-lg border border-border p-4 text-left hover:border-primary hover:bg-blue-50">
            <strong>{p.name}</strong> · {p.part_number}
            <span className="mt-1 block text-sm text-secondary">{p.manufacturer} · {p.category}</span>
            <span className="mt-1 line-clamp-2 text-xs text-muted">{describeSpecs(p.specifications) || "등록 규격 없음"}</span>
          </button>)}
        </div>
        <div className="flex justify-between text-sm font-bold text-primary">
          {page.offset>0 && <button type="button" className="p-2" onClick={()=>load(page.offset-8)}>← 이전</button>}
          {rows.length>8 && <button type="button" className="ml-auto p-2" onClick={()=>load(page.offset+8)}>다음 8개 →</button>}
        </div>
      </>}
    {create && <button className="mt-3 w-full rounded-lg border border-dashed border-primary p-4 text-primary"
      type="button" onClick={create}>＋ 찾는 부품이 없어요. 신규 등록하기</button>}
  </section>;
}
