import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
export type Listing = {
  id: string;
  name: string;
  manufacturer: string;
  part_number: string;
  category: string;
  supplier: string;
  region: string;
  qty: number;
  sale: number | null;
  rent: number | null;
};
type Mode = "buy" | "rent";
export type Deal = {
  received_at: string | null;
  part_id: string;
  id: string;
  partner: string;
  outgoing: boolean;
  can_manage: boolean;
  status: "approved" | "waiting" | "cancelled" | "rejected" | "done";
  kind: Mode;
  price: number;
  qty: number;
  starts: string;
  ends: string;
  note: string;
  name: string;
  part_number: string;
  created: string;
  need: string | null;
};
export type Need = {
  part_id?: string | null;
  catalog_specs?: Record<string,unknown>;
  requested_specs?: string;
  id: string;
  title: string;
  part: string;
  maker: string;
  code: string;
  region: string;
  company: string;
  qty: number;
  kind: Mode;
  mine: boolean;
  can_manage: boolean;
  deadline: string;
  days: number;
  closed: boolean;
  note: string;
  proposals:
    | null
    | {
        id: string;
        qty: number;
        price: number;
        delivery: string;
        ends: string;
        status: "accepted" | "rejected" | "waiting";
        supplier: string;
        part_id?: string;
        name: string;
        maker: string;
        code: string;
        note: string;
      }[];
};
export type Stock = {
  part_id: string;
  owned: number;
  archived: boolean;
  id: string;
  label: string;
  code: string;
  maker: string;
  sale: number | null;
  rental: number | null;
  qty: number;
  buy: boolean;
  rent: boolean;
};
export async function market<T>(
  action: string,
  payload: Record<string, string> = {},
  requestView = "",
) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) {
    const query = new URLSearchParams(
      Object.entries(payload).filter(([, v]) => !!v),
    );
    const path =
      action === "search" && !payload.id && query.size
        ? "/search?" + query
        : action === "requests"
          ? "/requests" + requestView
          : "";
    redirect(path ? "/login?next=" + encodeURIComponent(path) : "/login");
  }
  const { data: member, error: membershipError } = await db
    .from("company_members")
    .select("role,company_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) throw Error("기업 정보를 확인할 수 없습니다.");
  if (!member) redirect("/onboarding");
  const { data, error } = await db.rpc("market", { action, payload });
  if (error) throw Error("거래 정보를 확인할 수 없습니다.");
  return {
    today: new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10),
    rows: data as T[],
    manage: ["owner", "admin"].includes(member.role),
    companyId: member.company_id,
    db,
  };
}

export async function inventoryRows(db: Awaited<ReturnType<typeof createClient>>) {
  const stocks: Stock[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await db
      .from("inventories")
      .select(
        "id,part_id,quantity,archived_at,available_quantity,is_for_sale,is_for_rent,sale_price,rental_price,parts(name,part_number,manufacturer)",
      )
      .is("deleted_at", null)
      .order("id").range(offset, offset + 499);
    if (error) throw Error("재고 조회 실패");
    stocks.push(...(data ?? []).map((s) => {
      const p = Array.isArray(s.parts) ? s.parts[0] : s.parts;
      return {
        id: s.id,
        part_id:s.part_id, owned:s.quantity, archived:!!s.archived_at,
        code: p?.part_number ?? "",
        maker: p?.manufacturer ?? "",
        sale: s.sale_price,
        rental: s.rental_price,
        label: [p?.name, p?.part_number, p?.manufacturer].join(" · "),
        qty: s.available_quantity,
        buy: s.is_for_sale,
        rent: s.is_for_rent,
      };
    }));
    if (!data || data.length < 500) return stocks;
  }
}
