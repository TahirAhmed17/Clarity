import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ResetPasswordForm } from "@/components/auth/password-forms";
import { authMode } from "@/server/auth/mode";
import { createSupabaseServerClient } from "@/server/auth/supabase";
import { DemoNotice } from "@/components/auth/demo-notice";

export const metadata: Metadata = { title: "Choose a new password" };

/** Reached from a recovery email: /auth/callback has already turned the link into a session. */
async function Content() {
  await connection();
  if (authMode() !== "supabase") return <DemoNotice />;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/sign-in?error=link_expired");
  return <ResetPasswordForm />;
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}
