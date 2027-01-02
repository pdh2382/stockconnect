"use client";

import { signupMessage } from "@/lib/signup";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Building2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function SignupPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleSignup(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    setError("");

    if (loading) return;
    if (password.length < 8) {
      setError("비밀번호는 8자 이상이어야 합니다.");
      return;
    }

    if (password !== confirmPassword) {
      setError("비밀번호가 일치하지 않습니다.");
      return;
    }

    setLoading(true);

    try {
      const { data, error: signupError } =
        await supabase.auth.signUp({
          email: email.trim(),
          password,
        });

      if (signupError) {
        setError(signupMessage(signupError));
        return;
      }

      if (!data.session) {
        setError(signupMessage());
        return;
      }

      router.push("/onboarding");
      router.refresh();

    } catch {
      setError(signupMessage({status:0}));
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
            <Building2 size={32} />
          </div>

          <h1 className="text-2xl font-bold">
            StockConnect 시작하기
          </h1>

          <p className="mt-3 text-sm text-muted">
            기업 간 예비부품 조달망에 참여하세요.
          </p>
        </div>

        {/* 회원가입 폼 */}
        <form onSubmit={handleSignup} className="space-y-5">

          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-medium">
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
            <label htmlFor="password" className="mb-2 block text-sm font-medium">
              비밀번호
            </label>

            <p className="mb-2 text-xs text-muted">8자 이상 · 문자, 숫자와 기호 조합을 권장합니다.</p>
            <input
              id="password"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="8자 이상 입력하세요"
              required
              minLength={8}
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="confirmPassword" className="mb-2 block text-sm font-medium">
              비밀번호 확인
            </label>

            <input
              id="confirmPassword"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="비밀번호를 다시 입력하세요"
              required
              className={inputClass}
            />
          </div>

          {/* 오류 메시지 */}
          {error && (
            <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-danger">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-primary py-3 font-medium text-white transition hover:bg-primary-hover disabled:opacity-50"
          >
            {loading ? "가입 처리 중..." : "회원가입"}
          </button>

        </form>
        <Link href="/reset-password" className="mt-4 block text-center text-sm font-bold text-primary">비밀번호 재설정</Link>

        <p className="mt-6 text-center text-sm text-muted">
          이미 계정이 있으신가요?{" "}
          <Link href="/login" className="font-medium text-primary">
            로그인
          </Link>
        </p>

        {/* 가입 진행 단계 */}
        <div className="mt-8 flex items-center justify-center gap-3 border-t border-border pt-6 text-xs">
          <span className="font-semibold text-primary">
            ① 계정 생성
          </span>
          <span className="text-muted">→</span>
          <span className="text-muted">
            ② 기업 정보 등록
          </span>
        </div>

      </div>
    </section>
  );
}