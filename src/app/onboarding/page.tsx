import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function OnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  return (
    <section className="mx-auto max-w-3xl px-6 py-16">

      <div className="rounded-xl border border-border bg-surface p-8">

        <h1 className="text-2xl font-bold text-success">
          회원가입이 완료되었습니다.
        </h1>

        <p className="mt-4 text-secondary">
          가입 이메일: {user.email}
        </p>

        <p className="mt-3 text-muted">
          다음 단계에서는 기업 정보를 등록합니다.
        </p>

      </div>
    </section>
  );
}