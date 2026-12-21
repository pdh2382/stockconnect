import Link from "next/link";
import { redirect } from "next/navigation";
import { getInventoryRegistrationAccess } from "@/lib/inventory/access";
import InventoryRegistrationForm from "./registration-form";

export default async function NewInventoryPage() {
  const access = await getInventoryRegistrationAccess();
  if (access.status === "signed-out") redirect("/login");
  if (access.status === "no-company") redirect("/onboarding");

  return (
    <section className="mx-auto max-w-3xl px-6 py-12">
      <Link href="/inventory" className="text-sm font-medium text-primary hover:underline">
        ← 재고 관리로 돌아가기
      </Link>
      <h1 className="mt-5 text-3xl font-bold">부품 등록</h1>
      <p className="mb-8 mt-2 text-sm text-muted">
        공통 카탈로그에서 부품을 찾아 우리 기업의 재고와 거래 조건을 등록하세요.
      </p>
      {access.status === "ok" ? (
        <InventoryRegistrationForm />
      ) : (
        <p role="alert" className="rounded-lg border border-border bg-surface p-5 text-danger">
          {access.status === "error" ? "기업 소속 정보를 불러오지 못했습니다." : "기업 관리자만 재고를 등록할 수 있습니다."}
        </p>
      )}
    </section>
  );
}
