"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { LogIn } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(
    e: React.FormEvent<HTMLFormElement>
  ) {
    e.preventDefault();

    setError("");
    setLoading(true);

    try {
      const { error: loginError } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

      if (loginError) {
        setError("로그인에 실패했습니다. 이메일과 비밀번호를 확인해 주세요.");
        return;
      }

      const next = new URLSearchParams(window.location.search).get("next");
      router.replace(next && (next.startsWith("/search?") || ["/requests","/requests?compose=1","/requests?view=match"].includes(next)) ? next : "/onboarding");
      router.refresh();

    } catch {
      setError("로그인 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  const inputClass =
    "w-full rounded-lg border border-border px-4 py-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-blue-100";

  return (
    <section className="flex justify-center bg-linear-to-b from-blue-50 to-background px-4 py-10 sm:py-16">

      <div className="w-full max-w-md rounded-2xl border border-border bg-surface p-6 shadow-lg shadow-blue-950/5 sm:p-8">

        {/* 페이지 소개 */}
        <div className="mb-8 text-center">

          <div className="mb-4 inline-flex rounded-xl bg-blue-50 p-4 text-primary">
            <LogIn size={32} />
          </div>

          <h1 className="text-2xl font-bold">
            StockConnect 로그인
          </h1>

          <p className="mt-3 text-sm text-muted">
            등록된 계정으로 로그인하세요.
          </p>

        </div>

        {/* 로그인 폼 */}
        <form onSubmit={handleLogin} className="space-y-5">

          <div>
            <label
              htmlFor="email"
              className="mb-2 block text-sm font-medium"
            >
              이메일
            </label>

            <input
              id="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@company.com"
              required
              className={inputClass}
            />
          </div>

          <div>
            <label
              htmlFor="password"
              className="mb-2 block text-sm font-medium"
            >
              비밀번호
            </label>

            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호를 입력하세요"
              required
              className={inputClass}
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-danger"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-primary py-3 font-medium text-white transition hover:bg-primary-hover disabled:opacity-50"
          >
            {loading ? "로그인 중..." : "로그인"}
          </button>

        </form>
        <Link href="/reset-password" className="mt-4 block text-center text-sm font-bold text-primary">비밀번호 재설정</Link>

        <p className="mt-6 text-center text-sm text-muted">
          아직 계정이 없으신가요?{" "}
          <Link
            href="/signup"
            className="font-medium text-primary"
          >
            회원가입
          </Link>
        </p>

      </div>
    </section>
  );
}