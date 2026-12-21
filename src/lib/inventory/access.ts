import { createClient } from "@/lib/supabase/server";

export async function getInventoryRegistrationAccess() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { status: "signed-out" } as const;

  const { data: membership, error } = await supabase
    .from("company_members")
    .select("role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.warn("[inventory] Membership lookup failed:", error.code, error.message);
    return { status: "error" } as const;
  }
  if (!membership) return { status: "no-company" } as const;
  if (membership.role !== "owner" && membership.role !== "admin") {
    return { status: "forbidden" } as const;
  }

  return { status: "ok", supabase } as const;
}
