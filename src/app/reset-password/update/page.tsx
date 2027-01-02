import ResetForm from "../ResetForm";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";

export default async function UpdatePage() {
  const db=await createClient();
  if (!(await db.auth.getUser()).data.user) redirect("/reset-password?expired=1");
  return <ResetForm update />;
}
