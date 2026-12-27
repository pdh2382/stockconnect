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
        name: string;
        maker: string;
        code: string;
        note: string;
      }[];
};
export type Stock = {
  id: string;
  label: string;
  qty: number;
  buy: boolean;
  rent: boolean;
};
export async function market<T>(
  action: string,
  payload: Record<string, string> = {},
) {
  const db = await createClient();
  const {
    data: { user },
  } = await db.auth.getUser();
  if (!user) redirect("/login");
  const { data: member, error: membershipError } = await db
    .from("company_members")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();
  if (membershipError) throw Error("기업 정보를 확인할 수 없습니다.");
  if (!member) redirect("/onboarding");
  const { data, error } = await db.rpc("market", { action, payload });
  if (error) throw Error("거래 정보를 확인할 수 없습니다.");
  return {
    rows: data as T[],
    manage: ["owner", "admin"].includes(member.role),
    db,
  };
}
