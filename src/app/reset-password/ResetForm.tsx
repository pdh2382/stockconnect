"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { createClient } from "@/lib/supabase/client";

export default function ResetForm({update=false,expired=false}:{update?:boolean;expired?:boolean}) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState(expired?"링크가 만료되었거나 유효하지 않습니다. 같은 브라우저에서 다시 요청해 주세요.":"");
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY==="local-only") {
      setMessage("현재 환경에서는 비밀번호 재설정 메일을 발송할 수 없습니다.");
      return;
    }
    const form=e.currentTarget;
    const value=String(new FormData(form).get("value"));
    setBusy(true);
    try {
      const {auth}=createClient();
      if (update) {
        const {error}=await auth.updateUser({password:value});
        if (error) return setMessage("비밀번호 조건과 링크 만료 여부를 확인해 주세요.");
        form.reset();
        await auth.signOut({scope:"local"});
        window.location.replace("/login");
      } else {
        const {error}=await auth.resetPasswordForEmail(value,{redirectTo:location.origin+"/reset-password/callback"});
        setMessage(error?.status===429 ? "잠시 후 다시 요청해 주세요." :
          "해당 주소로 메일을 받을 수 있다면 재설정 링크가 전송됩니다. 같은 브라우저에서 열어 주세요.");
      }
    } catch {
      setMessage("인증 서버에 연결하지 못했습니다. 다시 시도해 주세요.");
    } finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="mx-auto my-12 max-w-md space-y-5 rounded-xl border border-border bg-surface p-6">
    <h1 className="text-xl font-bold">비밀번호 재설정</h1>
    <label className="block">{update?"새 비밀번호 (8자 이상)":"가입 이메일"}
      <input required type={update?"password":"email"} name="value" autoComplete={update?"new-password":"email"}
        minLength={update?8:undefined} className="mt-2 w-full rounded-lg border border-border p-3"/>
    </label>
    <button disabled={busy} className="w-full rounded-lg bg-primary py-3 text-white">{busy?"처리 중…":update?"비밀번호 변경":"재설정 메일 요청"}</button>
    {message && <p role="status" className="text-sm">{message}</p>}
    <Link href="/login" className="block text-center text-primary">로그인</Link>
  </form>;
}
