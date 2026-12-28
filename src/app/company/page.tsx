import Link from "next/link";
import { redirect } from "next/navigation";
import { Building2, Package, ArrowLeftRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

const roleLabels: Record<string, string> = {
  owner: "Owner · 최고 관리자",
  admin: "Admin · 관리자",
  member: "Member · 일반 직원",
};

export default async function CompanyPage() {
  const supabase = await createClient();

  // 1. 인증 상태 확인
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  // 2. 사용자 소속 정보 조회
  const { data: membership, error: membershipError } =
    await supabase
      .from("company_members")
      .select("company_id, role")
      .eq("user_id", user.id)
      .maybeSingle();

  if (membershipError) {
    console.error(membershipError);
    return <p className="p-8 text-danger">
      소속 정보를 불러오지 못했습니다.
    </p>;
  }

  if (!membership) {
    redirect("/onboarding");
  }

  // 3. 소속 기업 정보 조회
  const { data: company, error: companyError } =
    await supabase
      .from("companies")
      .select("*")
      .eq("id", membership.company_id)
      .single();

  if (companyError || !company) {
    console.error(companyError);
    return <p className="p-8 text-danger">
      기업 정보를 불러오지 못했습니다.
    </p>;
  }

  // 4. 사업자등록번호 표시 형식
  const businessNumber = company.business_number.replace(
    /^(\d{3})(\d{2})(\d{5})$/,
    "$1-$2-$3"
  );

  const companyInfo = [
    { label: "사업자등록번호", value: businessNumber },
    { label: "소재 지역", value: company.region },
    { label: "상세 주소", value: company.address },
    { label: "대표 연락처", value: company.phone },
    { label: "기업 소개", value: company.description },
  ];

  return (
    <section className="mx-auto max-w-4xl px-6 py-12">

      <div className="mb-8">
        <h1 className="text-3xl font-bold">내 기업</h1>
        <Link className="inline-block rounded-lg bg-primary px-5 py-3 font-bold text-white" href="/dashboard">기업 대시보드 →</Link>
        <p className="mt-2 text-muted">
          소속 기업 및 계정 정보를 확인하세요.
        </p>
      </div>

      {/* 기업 정보 */}
      <div className="rounded-xl border border-border bg-surface p-8">

        <div className="flex items-center gap-4">
          <div className="rounded-xl bg-blue-50 p-4 text-primary">
            <Building2 size={36} />
          </div>

          <div>
            <h2 className="text-2xl font-bold">
              {company.name}
            </h2>

            <p className="mt-1 text-sm text-muted">
              {company.industry || "업종 미등록"}
            </p>

            <span
              className={`mt-2 inline-block rounded-full px-3 py-1 text-xs font-medium ${
                company.is_verified
                  ? "bg-green-50 text-success"
                  : "bg-slate-100 text-muted"
              }`}
            >
              {company.is_verified
                ? "인증 기업"
                : "미인증 기업"}
            </span>
          </div>
        </div>

        <div className="mt-8 grid gap-6 border-t border-border pt-6 sm:grid-cols-2">
          {companyInfo.map((item) => (
            <div key={item.label}>
              <p className="text-sm text-muted">
                {item.label}
              </p>
              <p className="mt-2 whitespace-pre-wrap font-medium">
                {item.value || "미등록"}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* 계정 정보 */}
      <div className="mt-6 rounded-xl border border-border bg-surface p-8">

        <h2 className="mb-6 text-xl font-bold">
          내 계정 정보
        </h2>

        <div className="grid gap-6 sm:grid-cols-2">
          <div>
            <p className="text-sm text-muted">이메일</p>
            <p className="mt-2 font-medium">
              {user.email}
            </p>
          </div>

          <div>
            <p className="text-sm text-muted">
              기업 내 권한
            </p>

            <span className="mt-2 inline-block rounded-full bg-blue-50 px-3 py-1 text-sm font-medium text-primary">
              {roleLabels[membership.role] || membership.role}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-4 font-semibold text-primary"><Link href="/search">공급 재고 검색 →</Link><Link href="/requests?compose=1">긴급 조달 요청 작성 →</Link></div>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">

        <Link
          href="/inventory"
          className="flex items-center justify-center gap-3 rounded-lg bg-primary px-6 py-4 font-medium text-white hover:bg-primary-hover"
        >
          <Package size={20} />
          재고 관리
        </Link>

        <Link
          href="/transactions"
          className="flex items-center justify-center gap-3 rounded-lg border border-border bg-surface px-6 py-4 font-medium hover:bg-background"
        >
          <ArrowLeftRight size={20} />
          거래 내역
        </Link>

      </div>
    </section>
  );
}