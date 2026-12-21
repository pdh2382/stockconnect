"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getInventoryRegistrationAccess } from "@/lib/inventory/access";
import { catalogSearchPattern, parseInventoryForm, type CatalogPart } from "@/lib/inventory/validation";

const partSelect = "id,name,part_number,manufacturer,category";
const knownRejections = new Set([
  "이미 등록된 재고입니다.",
  "재고 등록 권한이 없습니다.",
  "소속된 기업이 없습니다.",
  "로그인이 필요합니다.",
]);

export async function searchCatalog(query: string): Promise<{ parts: CatalogPart[]; error?: string }> {
  if (typeof query !== "string" || !query.trim() || query.length > 120 || query.includes("*")) {
    return { parts: [], error: "별표 없이 부품명 또는 부품번호를 120자 이내로 입력해 주세요." };
  }
  const access = await getInventoryRegistrationAccess();
  if (access.status !== "ok") {
    return { parts: [], error: "부품을 검색할 권한이 없거나 로그인 세션이 만료되었습니다." };
  }

  const pattern = catalogSearchPattern(query);
  const [byNumber, byName] = await Promise.all([
    access.supabase.from("parts").select(partSelect).ilike("part_number", pattern).order("part_number").limit(12),
    access.supabase.from("parts").select(partSelect).ilike("name", pattern).order("name").limit(12),
  ]);
  const error = byNumber.error ?? byName.error;
  if (error) {
    console.warn("[inventory] Catalog search failed:", error.code, error.message);
    return { parts: [], error: "부품을 검색하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  const parts = [...new Map([...(byNumber.data ?? []), ...(byName.data ?? [])].map((part) => [part.id, part])).values()];
  return { parts: parts.slice(0, 12) };
}

export async function registerInventory(form: FormData): Promise<{ error: string }> {
  if (!(form instanceof FormData)) return { error: "재고 입력 형식이 올바르지 않습니다." };
  const access = await getInventoryRegistrationAccess();
  if (access.status !== "ok") {
    return { error: "재고를 등록할 권한이 없거나 로그인 세션이 만료되었습니다." };
  }

  const parsed = parseInventoryForm(form);
  if ("error" in parsed) return { error: parsed.error ?? "재고 입력값을 확인해 주세요." };

  const values = parsed.data;
  const selection = values.part;
  let part: Omit<CatalogPart, "id">;
  let description: string | null = null;

  if (selection.kind === "existing") {
    const { data, error } = await access.supabase.from("parts").select(partSelect).eq("id", selection.id).maybeSingle();
    if (error) {
      console.warn("[inventory] Selected part lookup failed:", error.code, error.message);
      return { error: "선택한 부품을 확인하지 못했습니다. 잠시 후 다시 시도해 주세요." };
    }
    if (!data) return { error: "선택한 부품을 찾을 수 없습니다. 다시 검색해 주세요." };
    part = data;
  } else {
    part = selection;
    description = selection.description;
  }

  const { data, error } = await access.supabase.rpc("register_inventory", {
    p_name: part.name,
    p_part_number: part.part_number,
    p_manufacturer: part.manufacturer,
    p_category: part.category,
    p_quantity: values.quantity,
    p_available_quantity: values.available,
    p_is_for_sale: values.sale,
    p_is_for_rent: values.rent,
    p_sale_price: values.salePrice,
    p_rental_price: values.rentalPrice,
    p_specifications: {},
    p_description: description,
  });

  if (error?.code === "23505") return { error: "이미 등록된 재고입니다." };
  if (error?.code === "P0001" && knownRejections.has(error.message)) return { error: error.message };
  if (error || !data) {
    console.warn("[inventory] Registration failed:", error?.code, error?.message);
    return { error: "재고를 등록하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }

  revalidatePath("/inventory");
  redirect("/inventory");
}
