import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import CompanyRegistrationForm from "@/components/CompanyRegistrationForm";

export default async function OnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membership, error } = await supabase
    .from("company_members")
    .select("company_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    console.error(error);

    return (
      <section className="mx-auto max-w-3xl px-6 py-16">
        <p className="text-danger">
          기업 소속 정보를 불러오지 못했습니다.
        </p>
      </section>
    );
  }

  if (membership) {
    redirect("/company");
  }

  return <CompanyRegistrationForm />;
}