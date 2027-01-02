"use client";
import QuantityFields from "@/components/QuantityFields";
import { describeSpecs } from "@/lib/specs";
import SpecEditor from "./SpecEditor";
import { PriceHint, usePrices } from "./PriceHint";
import { notifySuccess } from "./ActionNotice";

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
  private_specs?: Record<string,unknown> | null;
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

  const [specs,setSpecs] = useState<Record<string,unknown> | null>(inventory?.private_specs ?? {});
  const prices = usePrices(part?.id);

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
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (loading || conflict) return;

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

    if (!specs) {
      setError("규격 변환 후 저장할 내용을 확인해 주세요.");
      return;
    }
    setLoading(true);
    try {
      const { error: rpcError } = await supabase.rpc("save_inventory", {
        p_data: {
          id: inventory?.id, revision, part_id: part?.id,
          name:name.trim(), code:partNumber.trim(), maker:manufacturer.trim(),
          category:category.trim(), description:description.trim(),
          ...(part ? {notes:specs} : {specs}),
          quantity:total, available, sale:isForSale, rent:isForRent,
          price:isForSale ? sale : null, daily:isForRent ? rental : null,
        },
      });

      if (rpcError) {
        if (rpcError.code === "23505") {
          setError("이미 등록된 재고입니다. 재고 관리 또는 보관함에서 확인하세요.");
        } else if (rpcError.code === "P0001") {
          if (isEditing && rpcError.message.includes("재고가 변경되었거나")) {
            setConflict(true);
            setError("재고가 변경되었거나 수정 권한이 없습니다. 입력한 내용을 따로 보관한 후 최신 정보를 불러오세요. 저장하지 않은 입력은 사라집니다.");
          } else {
            setError(rpcError.message);
          }
        } else if (rpcError.code === "PGRST202") {
          setError("연결된 DB에 재고 저장 기능 업데이트가 필요합니다. 관리자에게 문의하세요.");
        } else {
          setError(isEditing ? "재고 수정 중 오류가 발생했습니다." : "재고 등록 중 오류가 발생했습니다.");
        }
        return;
      }

      // 7. 등록 완료 후 재고 목록으로 이동
      notifySuccess(isEditing ? "재고를 수정했습니다." : "재고를 등록했습니다.");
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

          {part && <p className="whitespace-pre-line text-sm md:col-span-2">공통 규격 · {describeSpecs(part.specifications) || "등록된 규격 없음"}</p>}
          <SpecEditor common={part?.specifications} initial={inventory?.private_specs ?? {}} change={setSpecs} />

        </div>
      </section>

      {/* 재고 수량 */}
      <section className="rounded-xl border border-border
                          bg-surface p-6">

        <h2 className="mb-6 text-xl font-bold">
          재고 정보
        </h2>

        <div className="grid gap-5 md:grid-cols-2">

          <QuantityFields total={quantity} available={availableQuantity} setTotal={setQuantity}
              setAvailable={setAvailableQuantity} className={inputClass} />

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
        {!part && <p className="text-sm text-muted">신규 부품은 비교할 등록가격이 없습니다. 기존 품번은 공통 부품을 선택하면 타사 등록가를 확인할 수 있습니다.</p>}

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
          {isForSale && part && <PriceHint prices={prices} mode="sale" apply={setSalePrice} />}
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
          {isForRent && part && <PriceHint prices={prices} mode="rent" apply={setRentalPrice} />}
        </div>

      </section>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger
                     p-4 text-sm text-danger"
        >
          {error}
          {conflict && (
            <button type="button" className="mt-3 block font-bold underline"
              onClick={() => window.location.reload()}>
              최신 재고 다시 불러오기
            </button>
          )}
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
    disabled={loading || conflict}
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
