"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export type Part = {
  id: string;
  name: string;
  part_number: string;
  manufacturer: string;
  category: string;
  specifications: Record<string, unknown>;
  description: string | null;
};

export type Inventory = {
  revision: string;
  id: string;
  quantity: number;
  available_quantity: number;
  is_for_sale: boolean;
  is_for_rent: boolean;
  sale_price: number | null;
  rental_price: number | null;
};

type Props = {
  part: Part | null;
  inventory?: Inventory;
  onBack?: () => void;
};

const categories = [
  "베어링",
  "모터",
  "센서",
  "밸브",
  "펌프",
  "기어",
  "벨트",
  "전기·전자부품",
  "공압·유압부품",
  "기타",
];

const inputClass =
  "w-full rounded-lg border border-border px-4 py-3 " +
  "outline-none focus:border-primary";

export default function InventoryDetailsForm({
  part,
  inventory,
  onBack,
}: Props) {
  const router = useRouter();
  const supabase = createClient();
  const isEditing = !!inventory;
  // A focus refresh can replace props while the original form values persist.
  const [revision] = useState(inventory?.revision);

  const [name, setName] = useState(part?.name ?? "");
  const [manufacturer, setManufacturer] =
    useState(part?.manufacturer ?? "");
  const [partNumber, setPartNumber] =
    useState(part?.part_number ?? "");
  const [category, setCategory] =
    useState(part?.category ?? "");
  const [description, setDescription] =
    useState(part?.description ?? "");

  const [simpleSpec,setSimpleSpec]=useState("");
  const [specifications, setSpecifications] =
    useState(
      JSON.stringify(part?.specifications ?? {}, null, 2)
    );

  const [quantity, setQuantity] = useState(
  String(inventory?.quantity ?? 1)
);

const [availableQuantity, setAvailableQuantity] =
  useState(
    String(inventory?.available_quantity ?? 0)
  );

const [isForSale, setIsForSale] = useState(
  inventory?.is_for_sale ?? false
);

const [isForRent, setIsForRent] = useState(
  inventory?.is_for_rent ?? false
);

const [salePrice, setSalePrice] = useState(
  inventory?.sale_price?.toString() ?? ""
);

const [rentalPrice, setRentalPrice] = useState(
  inventory?.rental_price?.toString() ?? ""
);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading) return;

    setError("");

    // 1. 필수 정보 검증
    if (
      !name.trim() ||
      !manufacturer.trim() ||
      !partNumber.trim() ||
      !category.trim()
    ) {
      setError("부품 필수 정보를 모두 입력해 주세요.");
      return;
    }

    // 2. 수량 검증
    const total = Number(quantity);
    const available = Number(availableQuantity);

    if (
      quantity.trim() === "" ||
      availableQuantity.trim() === "" ||
      !Number.isInteger(total) ||
      !Number.isInteger(available) ||
      total < 0 ||
      available < 0 ||
      available > total ||
      total > 2147483647
    ) {
      setError("재고 수량을 올바르게 입력해 주세요.");
      return;
    }

    // 3. 거래 방식 검증
    if (available > 0 && !isForSale && !isForRent) {
      setError("판매 또는 대여를 활성화해 주세요.");
      return;
    }

    // 4. 가격 검증
    const sale = Number(salePrice);
    const rental = Number(rentalPrice);

    if (
      isForSale &&
      (!Number.isInteger(sale) ||
        sale <= 0 ||
        sale > 2147483647)
    ) {
      setError("유효한 판매 가격을 입력해 주세요.");
      return;
    }

    if (
      isForRent &&
      (!Number.isInteger(rental) ||
        rental <= 0 ||
        rental > 2147483647)
    ) {
      setError("유효한 일일 대여 가격을 입력해 주세요.");
      return;
    }

    // 5. JSON 규격 검증
    let parsedSpecs: Record<string, unknown>;

    try {
      const parsed = JSON.parse(specifications || "{}");

      if (
        parsed === null ||
        typeof parsed !== "object" ||
        Array.isArray(parsed)
      ) {
        throw new Error("Invalid specifications");
      }

      parsedSpecs = parsed;
      if(!part && simpleSpec.trim()) parsedSpecs["규격 메모"]=simpleSpec.trim();
    } catch {
      setError("세부 규격을 올바른 JSON 형식으로 입력해 주세요.");
      return;
    }

    // 6. RPC 호출
    setLoading(true);

    try {
      const inventoryParams = {
  p_quantity: total,
  p_available_quantity: available,
  p_is_for_sale: isForSale,
  p_is_for_rent: isForRent,
  p_sale_price: isForSale ? sale : null,
  p_rental_price: isForRent ? rental : null,
};

const { error: rpcError } = inventory
  ? await supabase.rpc("update_inventory_checked", {
      p_revision: revision,
      p_inventory_id: inventory.id,
      ...inventoryParams,
    })
  : await supabase.rpc("register_inventory", {
      p_name: name.trim(),
      p_part_number: partNumber.trim(),
      p_manufacturer: manufacturer.trim(),
      p_category: category.trim(),
      p_specifications: parsedSpecs,
      p_description: description.trim() || null,
      ...inventoryParams,
    });
    
    if (rpcError) {

  if (rpcError.code === "23505") {
    setError("이미 등록된 재고입니다.");
  } else if (rpcError.code === "P0001") {
    setError(rpcError.message);
  } else {
    setError(
      isEditing
        ? "재고 수정 중 오류가 발생했습니다."
        : "재고 등록 중 오류가 발생했습니다."
    );
  }

  return;
}

      // 7. 등록 완료 후 재고 목록으로 이동
      router.replace("/inventory");
      router.refresh();

    } catch (err) {
      console.error(err);
      setError(
        isEditing
          ? "재고 수정 중 오류가 발생했습니다."
          : "재고 등록 중 오류가 발생했습니다."
      );
    } finally {
      setLoading(false);  
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">

      {/* 부품 기본 정보 */}
      <section className="rounded-xl border border-border
                          bg-surface p-6">

        <h2 className="mb-6 text-xl font-bold">
          {part ? "선택한 부품 정보" : "신규 부품 정보"}
        </h2>

        <div className="grid gap-5 md:grid-cols-2">

          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-medium">
              부품명 *
            </span>
            <input
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              readOnly={!!part}
              required
            />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium">
              제조사 *
            </span>
            <input
              className={inputClass}
              value={manufacturer}
              onChange={(e) => setManufacturer(e.target.value)}
              readOnly={!!part}
              required
            />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium">
              부품번호 *
            </span>
            <input
              className={inputClass}
              value={partNumber}
              onChange={(e) => setPartNumber(e.target.value)}
              readOnly={!!part}
              required
            />
          </label>

          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-medium">
              카테고리 *
            </span>

            {part ? (
              <input
                className={inputClass}
                value={category}
                readOnly
              />
            ) : (
              <select
                className={inputClass}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                required
              >
                <option value="">카테고리 선택</option>

                {categories.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            )}
          </label>

          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-medium">
              부품 설명
            </span>
            <textarea
              className={inputClass}
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              readOnly={!!part}
            />
          </label>

          {!part && <label className="space-y-2 md:col-span-2 text-sm font-medium">규격 메모 (선택)<input className={inputClass} placeholder="예) 내경 25 mm, 외경 52 mm, 양면 고무 씰" value={simpleSpec} maxLength={500} onChange={e=>setSimpleSpec(e.target.value)}/></label>}
          <details className="md:col-span-2" open={!!part}><summary className="cursor-pointer text-sm font-medium">{part?"등록 규격":"고급 규격 입력 (JSON)"}</summary>
          <label className="space-y-2 md:col-span-2">
            <span className="text-sm font-medium">
              세부 규격 (JSON)
            </span>
            <textarea
              className={`${inputClass} font-mono text-sm`}
              rows={4}
              value={specifications}
              onChange={(e) => setSpecifications(e.target.value)}
              readOnly={!!part}
            />
            <span className="block text-xs text-muted">
              입력할 규격이 없다면 그대로 두세요. 규격 메모는 같은 이름의 항목보다 우선합니다.
            </span>
          </label></details>

        </div>
      </section>

      {/* 재고 수량 */}
      <section className="rounded-xl border border-border
                          bg-surface p-6">

        <h2 className="mb-6 text-xl font-bold">
          재고 정보
        </h2>

        <div className="grid gap-5 md:grid-cols-2">

          <label className="space-y-2">
            <span className="text-sm font-medium">
              전체 보유 수량 *
            </span>
            <input
              type="number"
              min="0"
              max="2147483647"
              step="1"
              className={inputClass}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
            />
          </label>

          <label className="space-y-2">
            <span className="text-sm font-medium">
              거래 가능 수량 *
            </span>
            <input
              type="number"
              min="0"
              max={quantity}
              step="1"
              className={inputClass}
              value={availableQuantity}
              onChange={(e) =>
                setAvailableQuantity(e.target.value)
              }
              required
            />
          </label>

        </div>

        <p className="mt-4 text-sm text-muted">
          전체 수량은 비공개입니다. 대여 중이거나 자사에 필요한 수량을 뺀 만큼만 거래 가능 수량으로 입력하세요. 0개면 검색에 노출되지 않습니다.
        </p>

      </section>

      {/* 거래 조건 */}
      <section className="space-y-6 rounded-xl border
                          border-border bg-surface p-6">

        <h2 className="text-xl font-bold">
          거래 조건
        </h2>

        <div className="space-y-3">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={isForSale}
              onChange={(e) => setIsForSale(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span className="font-medium">판매 가능</span>
          </label>

          {isForSale && (
            <label className="block space-y-2">
              <span className="text-sm text-muted">
                개당 판매 가격 (원)
              </span>
              <input
                type="number"
                min="1"
                max="2147483647"
                step="1"
                className={inputClass}
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                required
              />
            </label>
          )}
        </div>

        <hr className="border-border" />

        <div className="space-y-3">
          <label className="flex items-center gap-3">
            <input
              type="checkbox"
              checked={isForRent}
              onChange={(e) => setIsForRent(e.target.checked)}
              className="h-4 w-4 accent-primary"
            />
            <span className="font-medium">대여 가능</span>
          </label>

          {isForRent && (
            <label className="block space-y-2">
              <span className="text-sm text-muted">
                개당 일일 대여 가격 (원)
              </span>
              <input
                type="number"
                min="1"
                max="2147483647"
                step="1"
                className={inputClass}
                value={rentalPrice}
                onChange={(e) => setRentalPrice(e.target.value)}
                required
              />
            </label>
          )}
        </div>

      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger
                     p-4 text-sm text-danger"
        >
          {error}
        </div>
      )}

      <div className="flex justify-end gap-3">
  <button
    type="button"
    onClick={() => {
      if (onBack) {
        onBack();
      } else {
        router.push("/inventory");
      }
    }}
    disabled={loading}
    className="rounded-lg border border-border
               px-6 py-3 disabled:opacity-50"
  >
    {isEditing ? "취소" : "이전 단계"}
  </button>

  <button
    type="submit"
    disabled={loading}
    className="rounded-lg bg-primary px-6 py-3
               font-medium text-white
               hover:bg-primary-hover
               disabled:opacity-50"
  >
    {loading
      ? isEditing
        ? "수정 중..."
        : "등록 중..."
      : isEditing
        ? "변경사항 저장"
        : "재고 등록하기"}
  </button>
</div>
    </form>
  );
}
