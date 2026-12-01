import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { ForgotPasswordForm } from "@/components/auth/password-forms";
import { authMode } from "@/server/auth/mode";
import { DemoNotice } from "@/components/auth/demo-notice";

export const metadata: Metadata = { title: "Reset your password" };

async function Content() {
  await connection();
  return authMode() === "supabase" ? <ForgotPasswordForm /> : <DemoNotice />;
}

export default function ForgotPasswordPage() {
  return (
    <Suspense fallback={null}>
      <Content />
    </Suspense>
  );
}
