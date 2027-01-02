import ActionNotice from "@/components/ActionNotice";
import FocusRefresh from "@/components/FocusRefresh";
import type { Metadata } from "next";
import { Suspense } from "react";

import Header from "@/components/Header";
import Footer from "@/components/Footer";

import "./globals.css";

export const metadata: Metadata = {
  title: "StockConnect | 기업 간 예비부품 조달망",
  description:
    "제조기업을 위한 예비부품 공유 및 긴급 조달 플랫폼",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="flex min-h-screen flex-col">

        <Suspense fallback={<div aria-hidden="true" className="min-h-28 border-b border-border bg-surface" />}>
          <Header />
          <FocusRefresh />
        </Suspense>

        {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "local-only" && (
          <meta name="stockconnect-environment" content="local-only" />
        )}
        <main className="flex-1">
          {children}
        </main>

        <ActionNotice />
        <Footer />

      </body>
    </html>
  );
}