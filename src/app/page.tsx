import Link from "next/link";
import {
  Search,
  Zap,
  Package,
  Handshake,
  ArrowRight,
} from "lucide-react";

const features = [
  {
    title: "부품 검색",
    description: "다른 기업이 보유한 예비부품과 가용 재고를 확인하세요.",
    icon: Search,
    href: "/search",
  },
  {
    title: "긴급 조달",
    description: "긴급하게 필요한 부품을 요청하고 공급 제안을 받아보세요.",
    icon: Zap,
    href: "/requests",
  },
  {
    title: "재고 공유",
    description: "보유 중인 예비부품을 등록하고 다른 기업과 공유하세요.",
    icon: Package,
    href: "/inventory",
  },
  {
    title: "기업 간 거래",
    description: "필요한 부품을 구매하거나 대여하고 거래 내역을 관리하세요.",
    icon: Handshake,
    href: "/transactions",
  },
];

export default function Home() {
  return (
    <>
      {/* Hero Section */}
      <section className="bg-linear-to-br from-slate-950 via-slate-900 to-blue-950 text-white">
        <div className="mx-auto max-w-7xl px-5 py-10 md:py-20">

          <p className="mb-5 text-sm font-semibold tracking-widest text-blue-300">
            제조기업을 위한 긴급 예비부품 조달망
          </p>

          <h1 className="text-3xl font-bold leading-tight break-keep tracking-tight md:text-5xl">
            설비가 멈췄을 때,
            <br />
            가까운 기업에서 부품을 찾으세요.
          </h1>

          <p className="mt-6 max-w-2xl break-keep text-lg leading-relaxed text-slate-300">
            품번으로 가용 재고와 판매·대여 가격을 비교하세요.
            재고가 없다면 필요 기한을 올리고 여러 기업의 공급 제안을 받으세요.

          </p>

          {/* 검색창 */}
          <form
            action="/search"
            method="get"
            className="mt-10 flex max-w-2xl items-center gap-3 rounded-xl bg-white p-2"
          >
            <Search
              size={22}
              className="ml-3 shrink-0 text-slate-400"
            />

            <input
              type="search"
              name="q"
              aria-label="부품 검색"
              placeholder="부품명, 품번, 제조사 검색"
              className="min-w-0 flex-1 px-2 py-3 text-slate-900 outline-none"
            />

            <button
              type="submit"
              className="rounded-lg bg-primary px-6 py-3 font-medium text-white hover:bg-primary-hover"
            >
              검색
            </button>
          </form>

          {/* 주요 기능 버튼 */}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/requests?compose=1"
              className="flex items-center gap-2 rounded-lg bg-primary px-5 py-3 font-medium hover:bg-primary-hover"
            >
              <Zap size={18} />
              긴급 조달 요청
            </Link>

            <Link
              href="/inventory/new"
              className="flex items-center gap-2 rounded-lg border border-slate-500 px-5 py-3 font-medium hover:bg-slate-800"
            >
              <Package size={18} />
              보유 부품 등록
            </Link>
            <Link className="self-center px-2 text-sm font-semibold text-blue-200" href="/requests?view=match">내 재고와 품번이 맞는 요청 →</Link>
          </div>

        </div>
      </section>

      {/* Features Section */}
      <section className="mx-auto max-w-7xl px-6 py-16">

        <p className="mb-2 text-sm font-semibold text-primary">
          수요 기업과 공급 기업의 이용 방법
        </p>

        <h2 className="text-3xl font-bold">
          설비 복구에 필요한 부품을 연결합니다
        </h2>

        <p className="mt-3 text-muted">
          수요 기업은 납기와 비용을 비교하고, 공급 기업은 유휴 재고를 판매하거나 대여할 수 있습니다.
        </p>

        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">

          {features.map((feature) => {
            const Icon = feature.icon;

            return (
              <Link
                key={feature.title}
                href={feature.href}
                className="group rounded-xl border border-border bg-surface p-6 transition hover:border-primary hover:shadow-md"
              >
                <div className="mb-5 inline-flex rounded-lg bg-blue-50 p-3 text-primary">
                  <Icon size={26} />
                </div>

                <h3 className="text-lg font-bold">
                  {feature.title}
                </h3>

                <p className="mt-3 text-sm leading-relaxed text-muted">
                  {feature.description}
                </p>

                <div className="mt-6 flex items-center gap-2 text-sm font-medium text-primary">
                  자세히 보기
                  <ArrowRight size={16} />
                </div>
              </Link>
            );
          })}

        </div>
      </section>
    </>
  );
}