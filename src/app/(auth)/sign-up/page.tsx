import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { authMode, safeNext } from "@/server/auth/mode";
import { getEnv } from "@/server/config/env";
import { DemoNotice } from "@/components/auth/demo-notice";

export const metadata: Metadata = { title: "Create your account" };

type Params = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: Params }) {
  await connection();
  if (authMode() !== "supabase") return <DemoNotice />;
  const params = await searchParams;
  return <AuthForm mode="sign-up" next={safeNext(typeof params.next === "string" ? params.next : null)} googleEnabled={getEnv().GOOGLE_AUTH_ENABLED === "true"} />;
}

export default function SignUpPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<div className="h-96 w-full max-w-md rounded-[1.75rem] bg-white/60" aria-busy="true" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
