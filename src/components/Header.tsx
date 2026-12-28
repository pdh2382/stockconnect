import Link from "next/link";
import {
  Boxes,
  LayoutDashboard,
  Search,
  Zap,
  Package,
  Handshake,
  CircleUser,
} from "lucide-react";

import { createClient } from "@/lib/supabase/server";
import LogoutButton from "@/components/LogoutButton";

const navigation = [
  {
    name: "부품 검색",
    href: "/search",
    icon: Search,
  },
  {
    name: "긴급 조달",
    href: "/requests",
    icon: Zap,
  },
  {
    name: "재고 관리",
    href: "/inventory",
    icon: Package,
  },
  {
    name: "거래 관리",
    href: "/transactions",
    icon: Handshake,
  },
];

export default async function Header() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  return (
    <header className="border-b border-border bg-surface">

      {/* 상단 헤더 */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-3 sm:px-6 sm:py-5">

        {/* 로고 */}
        <Link href="/" className="flex items-center gap-1 sm:gap-3">
          <div className="rounded-lg bg-primary p-2.5 text-white">
            <Boxes size={26} />
          </div>

          <div>
            <span className="text-base sm:text-xl font-bold">
              StockConnect
            </span>

            <p className="text-xs text-muted">
              기업 간 예비부품 조달망
            </p>
          </div>
        </Link>

        {/* 인증 상태에 따른 버튼 */}
        <div className="flex items-center gap-1 sm:gap-3">

          {user ? (
            <>
              <Link
                href="/company"
                className="flex items-center gap-1 rounded-lg px-1 sm:px-4 py-2 text-sm font-medium text-secondary hover:bg-background"
              >
                <CircleUser size={18} />
                내 기업
              </Link>

              <LogoutButton />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="rounded-lg px-2 sm:px-4 py-2 text-sm font-medium text-secondary hover:bg-background"
              >
                로그인
              </Link>

              <Link
                href="/signup"
                className="rounded-lg bg-primary px-2 sm:px-4 py-2 text-sm font-medium text-white transition hover:bg-primary-hover"
              >
                기업 등록
              </Link>
            </>
          )}

        </div>
      </div>

      {/* 내비게이션 */}
      <div className="border-t border-border">
        <nav className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-1 px-3 sm:justify-start sm:gap-8 sm:px-6">

          {user && <Link href="/dashboard" className="flex items-center gap-2 text-xs font-bold text-primary sm:text-sm"><LayoutDashboard className="hidden sm:block" size={18} />대시보드</Link>}
          {navigation.map((item) => {
            const Icon = item.icon;

            return (
              <Link
                key={item.name}
                href={item.href}
                className="flex shrink-0 items-center gap-2 py-4 text-xs sm:text-sm font-medium text-secondary transition hover:text-primary"
              >
                <Icon className="hidden sm:block" size={18} />
                {item.name}
              </Link>
            );
          })}

        </nav>
      </div>

    </header>
  );
}