import Link from "next/link";
import { redirect, notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import InventoryDetailsForm from "@/components/InventoryDetailsForm";

type Props = {
  params: Promise<{ id: string }>;
};

export default async function EditInventoryPage({
  params,
}: Props) {
  const { id } = await params;
  const supabase = await createClient();

  // 1. 로그인 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. 기업 소속 확인
  const { data: membership, error: membershipError } =
    await supabase
      .from("company_members")
      .select("company_id, role")
      .eq("user_id", user.id)
      .maybeSingle();

  if (membershipError) {
    console.error(
      "Membership query failed:",
      JSON.stringify(membershipError)
    );

    return (
      <section className="mx-auto max-w-4xl px-6 py-12">
        <p className="text-danger">
          기업 소속 정보를 불러오지 못했습니다.
        </p>
      </section>
    );
  }

  if (!membership) {
    redirect("/onboarding");
  }

  // 3. 수정 권한 확인
  if (!["owner", "admin"].includes(membership.role)) {
    redirect("/inventory");
  }

  // 4. 재고 ID 형식 확인
  const uuidPattern =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

  if (!uuidPattern.test(id)) {
    notFound();
  }

  // 5. 수정할 재고 조회
  const { data: inventory, error } = await supabase
    .from("inventories")
    .select(`
      id,
      revision,
      private_specs,
      archived_at,
      quantity,
      available_quantity,
      is_for_sale,
      is_for_rent,
      sale_price,
      rental_price,
      parts (
        id,
        name,
        part_number,
        manufacturer,
        category,
        specifications,
        description
      )
    `)
    .is("deleted_at", null)
      .eq("id", id)
    .eq("company_id", membership.company_id)
    .maybeSingle();

  if (error) {
    console.error(
      "Inventory query failed:",
      JSON.stringify(error)
    );

    return (
      <section className="mx-auto max-w-4xl px-6 py-12">
        <p className="text-danger">
          {error.code === "42703"
            ? "연결된 DB에 재고 수정용 업데이트가 없습니다. 관리자에게 013 이후 적용 여부를 문의하세요."
            : "재고 정보를 불러오지 못했습니다."}
        </p>
      </section>
    );
  }

  if (inventory?.archived_at) redirect("/inventory?view=archived");
  if (!inventory) {
    notFound();
  }

  const part = Array.isArray(inventory.parts)
    ? inventory.parts[0]
    : inventory.parts;

  if (!part) {
    notFound();
  }

  // 6. 수정 페이지 렌더링
  return (
    <section className="mx-auto max-w-4xl px-6 py-12">
      <Link
        href="/inventory"
        className="mb-6 inline-flex items-center gap-2
                   text-sm text-muted hover:text-primary"
      >
        <ArrowLeft size={16} />
        재고 관리로 돌아가기
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl font-bold">
          재고 수정
        </h1>

        <p className="mt-2 text-muted">
          보유 수량 및 거래 조건을 수정하세요.
        </p>
      </div>

      <InventoryDetailsForm
        key={inventory.id}
        part={part}
        inventory={inventory}
      />
    </section>
  );
}
