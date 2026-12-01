import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { AuthForm } from "@/components/auth/auth-form";
import { noticeFor } from "@/components/auth/auth-notices";
import { DemoNotice } from "@/components/auth/demo-notice";
import { authMode, safeNext } from "@/server/auth/mode";
import { getEnv } from "@/server/config/env";

export const metadata: Metadata = { title: "Sign in" };

type Params = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: Params }) {
  await connection();
  if (authMode() !== "supabase") return <DemoNotice />;
  const params = await searchParams;
  const next = safeNext(typeof params.next === "string" ? params.next : null);
  return <AuthForm mode="sign-in" next={next} googleEnabled={getEnv().GOOGLE_AUTH_ENABLED === "true"} notice={noticeFor(params)} />;
}

export default function SignInPage({ searchParams }: { searchParams: Params }) {
  return (
    <Suspense fallback={<div className="h-96 w-full max-w-md rounded-[1.75rem] bg-white/60" aria-busy="true" />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}
