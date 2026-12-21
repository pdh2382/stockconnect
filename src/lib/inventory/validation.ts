export const MAX_PG_INTEGER = 2_147_483_647;
export const MAX_PART_TEXT = 120;
export const MAX_DESCRIPTION = 1000;

export type CatalogPart = {
  id: string;
  name: string;
  part_number: string;
  manufacturer: string;
  category: string;
};

function readText(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value.trim() : "";
}

function integer(form: FormData, name: string, minimum = 0) {
  const raw = readText(form, name);
  if (!/^\d+$/.test(raw)) return null;
  const value = Number(raw);
  return Number.isInteger(value) && value >= minimum && value <= MAX_PG_INTEGER
    ? value
    : null;
}

export function parseInventoryForm(form: FormData) {
  const mode = readText(form, "mode");
  const partId = readText(form, "part_id");
  const part = {
    name: readText(form, "name"),
    part_number: readText(form, "part_number"),
    manufacturer: readText(form, "manufacturer"),
    category: readText(form, "category"),
  };
  const description = readText(form, "description");

  if (mode === "existing") {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(partId)) {
      return { error: "등록할 부품을 검색 결과에서 선택해 주세요." } as const;
    }
  } else if (mode === "new") {
    if (Object.values(part).some((value) => value.length === 0 || value.length > MAX_PART_TEXT)) {
      return { error: "부품명, 부품번호, 제조사, 카테고리를 각각 120자 이내로 입력해 주세요." } as const;
    }
    if (description.length > MAX_DESCRIPTION) {
      return { error: "부품 설명은 1,000자 이내로 입력해 주세요." } as const;
    }
  } else {
    return { error: "기존 부품을 선택하거나 새 부품 등록을 선택해 주세요." } as const;
  }

  const quantity = integer(form, "quantity");
  const available = integer(form, "available_quantity");
  if (quantity === null || available === null || available > quantity) {
    return { error: "전체 수량과 거래 가능 수량은 0 이상의 정수여야 하며, 거래 가능 수량이 전체를 초과할 수 없습니다." } as const;
  }

  const sale = form.get("is_for_sale") === "on";
  const rent = form.get("is_for_rent") === "on";
  if (available > 0 && !sale && !rent) {
    return { error: "거래 가능 수량이 있으면 판매 또는 대여를 선택해 주세요." } as const;
  }

  const salePrice = sale ? integer(form, "sale_price", 1) : null;
  const rentalPrice = rent ? integer(form, "rental_price", 1) : null;
  if ((sale && salePrice === null) || (rent && rentalPrice === null)) {
    return { error: "선택한 거래 방식의 가격을 1원 이상의 정수로 입력해 주세요." } as const;
  }

  return {
    data: {
      part: mode === "existing"
        ? { kind: "existing" as const, id: partId }
        : { kind: "new" as const, ...part, description: description || null },
      quantity,
      available,
      sale,
      rent,
      salePrice,
      rentalPrice,
    },
  } as const;
}

export function catalogSearchPattern(query: string) {
  return "%" + query.trim().replace(/[\\%_*]/g, (character) => "\\" + character) + "%";
}
