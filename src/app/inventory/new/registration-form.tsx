"use client";

import { useState, type FormEvent } from "react";
import { MAX_DESCRIPTION, MAX_PART_TEXT, MAX_PG_INTEGER, type CatalogPart } from "@/lib/inventory/validation";
import { registerInventory, searchCatalog } from "./actions";

const card = "rounded-xl border border-border bg-surface p-5 sm:p-6";
const input = "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100";
const secondary = "rounded-lg border border-border px-4 py-2.5 text-sm font-medium hover:bg-background disabled:opacity-50";
const partFields = [
  ["name", "부품명", "예: 산업용 볼 베어링"],
  ["part_number", "부품번호", "예: 6205-2RS"],
  ["manufacturer", "제조사", "예: 가상 제조사"],
  ["category", "카테고리", "예: 베어링"],
] as const;

export default function InventoryRegistrationForm() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CatalogPart[] | null>(null);
  const [searchError, setSearchError] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [searching, setSearching] = useState(false);
  const [saving, setSaving] = useState(false);
  const [selected, setSelected] = useState<CatalogPart | null>(null);
  const [newPart, setNewPart] = useState(false);
  const [sale, setSale] = useState(false);
  const [rent, setRent] = useState(false);

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searching || saving) return;
    setSearching(true);
    setSearchError("");
    setResults(null);
    try {
      const result = await searchCatalog(query);
      if (result.error) setSearchError(result.error);
      else setResults(result.parts);
    } catch {
      setSearchError("검색 요청을 완료하지 못했습니다. 다시 시도해 주세요.");
    } finally {
      setSearching(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || (!selected && !newPart)) return;
    const formData = new FormData(event.currentTarget);
    setSaving(true);
    setSubmitError("");
    try {
      const result = await registerInventory(formData);
      if (result?.error) setSubmitError(result.error);
    } catch {
      setSubmitError("등록 결과를 확인하지 못했습니다. 재고 목록을 확인한 뒤 다시 시도해 주세요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className={card} aria-labelledby="catalog-heading">
        <h2 id="catalog-heading" className="text-lg font-semibold">1. 부품 찾기</h2>
        <form className="mt-3 flex items-end gap-2" onSubmit={handleSearch}>
          <label className="min-w-0 flex-1 text-sm font-medium">
            부품명 또는 부품번호
            <input className={input} value={query} onChange={(event) => setQuery(event.target.value)} maxLength={MAX_PART_TEXT} required />
          </label>
          <button className={secondary} type="submit" disabled={searching || saving}>
            {searching ? "검색 중" : "검색"}
          </button>
        </form>
        {searchError && <p role="alert" className="mt-3 text-sm text-danger">{searchError}</p>}
        {results !== null && (
          <div className="mt-4">
            <p role="status" className="text-sm text-muted">
              {results.length ? `검색 결과 ${results.length}개` : "일치하는 부품을 찾지 못했습니다."}
            </p>
            {results.length > 0 && (
              <ul className="mt-2 space-y-2">
                {results.map((part) => (
                  <li key={part.id}>
                    <button type="button" aria-pressed={selected?.id === part.id} disabled={saving}
                      onClick={() => { setSelected(part); setNewPart(false); setSubmitError(""); }}
                      className="w-full rounded-lg border border-border p-3 text-left text-sm hover:bg-background aria-pressed:border-primary aria-pressed:bg-background disabled:opacity-50">
                      <span className="block font-semibold">{part.name}</span>
                      <span className="text-muted">{part.manufacturer} · {part.part_number} · {part.category}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {!newPart && (
              <button type="button" className="mt-4 text-sm font-medium text-primary underline-offset-4 hover:underline disabled:opacity-50"
                disabled={saving} onClick={() => { setNewPart(true); setSelected(null); setSubmitError(""); }}>
                찾는 부품이 없어요. 새 부품 등록
              </button>
            )}
          </div>
        )}
      </section>

      {(selected || newPart) && (
        <form onSubmit={handleSubmit} className={card} aria-busy={saving}>
          <input type="hidden" name="mode" value={newPart ? "new" : "existing"} />
          {selected && <input type="hidden" name="part_id" value={selected.id} />}
          <fieldset disabled={saving} className="disabled:opacity-70">
            <legend className="text-lg font-semibold">2. 재고와 거래 조건</legend>
            {selected && (
              <p className="mt-3 rounded-lg bg-background p-3 text-sm">
                선택한 부품: <strong>{selected.name}</strong> · {selected.manufacturer} · {selected.part_number}
              </p>
            )}
            {newPart && (
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                {partFields.map(([name, label, placeholder]) => (
                  <label key={name} className="text-sm font-medium">
                    {label}
                    <input name={name} placeholder={placeholder} className={input} maxLength={MAX_PART_TEXT} required />
                  </label>
                ))}
                <label className="text-sm font-medium sm:col-span-2">
                  부품 설명 (선택)
                  <textarea name="description" rows={3} maxLength={MAX_DESCRIPTION} className={input} />
                </label>
              </div>
            )}
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium">
                전체 보유 수량 (개)
                <input name="quantity" type="number" min={0} max={MAX_PG_INTEGER} step={1} className={input} required />
              </label>
              <label className="text-sm font-medium">
                거래 가능 수량 (개)
                <input name="available_quantity" type="number" min={0} max={MAX_PG_INTEGER} step={1} defaultValue={0} className={input} required />
              </label>
            </div>
            <p className="mt-2 text-xs text-muted">다른 기업에는 거래 가능 수량만 표시됩니다.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input name="is_for_sale" type="checkbox" checked={sale} onChange={(event) => setSale(event.target.checked)} /> 판매 가능
                </label>
                {sale && <label className="mt-2 block text-sm">개당 판매 가격 (원)
                  <input name="sale_price" type="number" min={1} max={MAX_PG_INTEGER} step={1} className={input} required />
                </label>}
              </div>
              <div>
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input name="is_for_rent" type="checkbox" checked={rent} onChange={(event) => setRent(event.target.checked)} /> 대여 가능
                </label>
                {rent && <label className="mt-2 block text-sm">개당 일일 대여 가격 (원)
                  <input name="rental_price" type="number" min={1} max={MAX_PG_INTEGER} step={1} className={input} required />
                </label>}
              </div>
            </div>
          </fieldset>
          {submitError && <p role="alert" className="mt-4 text-sm text-danger">{submitError}</p>}
          <button type="submit" disabled={saving} className="mt-6 rounded-lg bg-primary px-5 py-3 text-sm font-medium text-white hover:bg-primary-hover disabled:opacity-50">
            {saving ? "등록 중…" : "재고 등록"}
          </button>
        </form>
      )}
    </div>
  );
}
