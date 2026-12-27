"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export default function LogoutButton() {
  const router = useRouter();
  const supabase = createClient();

  const [loading, setLoading] = useState(false);

  async function handleLogout() {
    setLoading(true);

    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });

      if (error) {
        throw error;
      }

      router.replace("/");
      router.refresh();

    } catch {
      alert("로그아웃 중 오류가 발생했습니다.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <button
      onClick={handleLogout}
      disabled={loading}
      className="flex items-center gap-2 rounded-lg border border-border px-2 sm:px-4 py-2 text-sm font-medium text-secondary hover:bg-background disabled:opacity-50"
    >
      <LogOut size={16} />
      {loading ? "로그아웃 중..." : "로그아웃"}
    </button>
  );
}