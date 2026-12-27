import Link from "next/link";
import { Boxes } from "lucide-react";

const footerLinks = [
  { name: "부품 검색", href: "/search" },
  { name: "긴급 조달", href: "/requests" },
  { name: "재고 관리", href: "/inventory" },
  { name: "거래 관리", href: "/transactions" },
];

export default function Footer() {
  return (
    <footer className="border-t border-border bg-slate-100">
      <div className="mx-auto max-w-7xl px-6 py-10">

        <div className="grid gap-8 md:grid-cols-2">

          {/* 서비스 소개 */}
          <div>
            <Link href="/" className="flex items-center gap-2">
              <Boxes size={24} className="text-primary" />

              <span className="text-lg font-bold">
                StockConnect
              </span>
            </Link>

            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">
              제조기업을 연결하는 예비부품 공유 및
              긴급 조달 플랫폼
            </p>
          </div>

          {/* 서비스 메뉴 */}
          <div>
            <h2 className="mb-4 text-sm font-semibold">
              서비스
            </h2>

            <div className="flex flex-col gap-3">
              {footerLinks.map((item) => (
                <Link
                  key={item.name}
                  href={item.href}
                  className="text-sm text-muted hover:text-primary"
                >
                  {item.name}
                </Link>
              ))}
            </div>
          </div>

        </div>

        {/* 하단 정보 */}
        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-6">

          <p className="text-xs text-muted">
            © 2026 StockConnect. All rights reserved.
          </p>

          <span className="rounded-md bg-slate-200 px-3 py-1 text-xs text-secondary">
            공모전 시연용 · 실제 결제 없음
          </span>

        </div>
      </div>
    </footer>
  );
}