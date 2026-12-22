"use client";

import { useState } from "react";
import { Search, Plus, Package } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

import InventoryDetailsForm, {
  type Part,
} from "@/components/InventoryDetailsForm";

export default function InventoryRegistrationForm() {
  const supabase = createClient();

  const [query, setQuery] = useState("");
  const [parts, setParts] = useState<Part[]>([]);
  const [selectedPart, setSelectedPart] =
    useState<Part | null>(null);

  const [mode, setMode] = useState<
    "search" | "existing" | "new"
  >("search");

  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState("");

  async function handleSearch(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    const keyword = query.trim();

    if (!keyword || loading) return;

    setLoading(true);
    setError("");
    setSearched(false);
    setParts([]);

    try {
      // 검색 대상 컬럼별 조회
      const columns = [
        "name",
        "part_number",
        "manufacturer",
      ] as const;

      const results = await Promise.all(
        columns.map((column) =>
          supabase
            .from("parts")
            .select("*")
            .ilike(column, `%${keyword}%`)
            .order("name")
            .limit(20)
        )
      );

      const uniqueParts = new Map<string, Part>();

      for (const result of results) {
        if (result.error) {
          throw result.error;
        }

        for (const part of result.data ?? []) {
          uniqueParts.set(part.id, part);
        }
      }

      setParts(
        Array.from(uniqueParts.values()).slice(0, 20)
      );

      setSearched(true);
    } catch (err) {
      console.error("Part search failed:", err);
      setError("부품 검색 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  function handleSelect(part: Part) {
    setSelectedPart(part);
    setMode("existing");
  }

  function handleNewPart() {
    setSelectedPart(null);
    setMode("new");
  }

  return (
    <div className="space-y-6">

      {mode === "search" && (
        <section className="rounded-xl border
                            border-border bg-surface p-6">

          <h2 className="text-xl font-bold">
            기존 부품 검색
          </h2>

          <p className="mt-2 text-sm text-muted">
            이미 등록된 부품이 있는지 먼저 검색하세요.
          </p>

          <form
            onSubmit={handleSearch}
            className="mt-6 flex gap-3"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="부품명, 제조사 또는 부품번호"
              className="min-w-0 flex-1 rounded-lg
                         border border-border px-4 py-3
                         outline-none focus:border-primary"
            />

            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="flex items-center gap-2 rounded-lg
                         bg-primary px-5 py-3 text-white
                         disabled:opacity-50"
            >
              <Search size={18} />
              {loading ? "검색 중..." : "검색"}
            </button>
          </form>

          {error && (
            <p className="mt-4 text-sm text-danger">
              {error}
            </p>
          )}

          {searched && (
            <div className="mt-6 space-y-3">

              <p className="text-sm text-muted">
                검색 결과 {parts.length}건
                {parts.length === 20 && " (최대 20건 표시)"}
              </p>

              {parts.map((part) => (
                <button
                  type="button"
                  key={part.id}
                  onClick={() => handleSelect(part)}
                  className="flex w-full items-center gap-4
                             rounded-lg border border-border
                             p-4 text-left hover:border-primary
                             hover:bg-background"
                >
                  <Package
                    size={28}
                    className="shrink-0 text-muted"
                  />

                  <div>
                    <p className="font-semibold">
                      {part.name}
                    </p>

                    <p className="mt-1 text-sm text-muted">
                      {part.manufacturer}
                      {" · "}
                      {part.part_number}
                    </p>

                    <p className="text-xs text-muted">
                      {part.category}
                    </p>
                  </div>
                </button>
              ))}

              {parts.length === 0 && (
                <div className="rounded-lg bg-background
                                p-8 text-center">
                  <p className="font-medium">
                    검색 결과가 없습니다.
                  </p>

                  <p className="mt-2 text-sm text-muted">
                    신규 부품으로 등록할 수 있습니다.
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={handleNewPart}
                className="flex w-full items-center
                           justify-center gap-2 rounded-lg
                           border border-dashed border-primary
                           px-4 py-4 font-medium text-primary"
              >
                <Plus size={18} />
                찾는 부품이 없어요. 신규 등록하기
              </button>
            </div>
          )}
        </section>
      )}

      {mode === "existing" && selectedPart && (
  <InventoryDetailsForm
    key={selectedPart.id}
    part={selectedPart}
    onBack={() => setMode("search")}
  />
)}

      {mode === "new" && (
  <InventoryDetailsForm
    key="new"
    part={null}
    onBack={() => setMode("search")}
  />
)}
    </div>
  );
}