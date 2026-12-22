import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import InventoryRegistrationForm from "@/components/InventoryRegistrationForm";

export default async function NewInventoryPage() {
  const supabase = await createClient();

  // 1. 로그인 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. 기업 소속 확인
  const { data: membership, error } = await supabase
    .from("company_members")
    .select("company_id, role")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(
      "Membership query failed:",
      JSON.stringify(error, null, 2)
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

  // 3. 재고 등록 권한 확인
  if (!["owner", "admin"].includes(membership.role)) {
    redirect("/inventory");
  }

  // 4. 등록 페이지 렌더링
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
          부품 등록
        </h1>

        <p className="mt-2 text-muted">
          보유 부품과 재고 정보를 등록하세요.
        </p>
      </div>

      <InventoryRegistrationForm />
    </section>
  );
}