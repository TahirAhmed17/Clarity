import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Onboarding } from "@/components/auth/onboarding";
import { resolveIdentity } from "@/server/auth/identity";
import { getRepository } from "@/server/data";

export const metadata: Metadata = { title: "Welcome" };

async function Content() {
  await connection();
  const identity = await resolveIdentity();
  if (!identity) redirect("/sign-in?next=/onboarding");
  if (identity.kind !== "user") redirect("/app"); // the demo has no onboarding
  const repo = await getRepository();
  const profile = await repo.getProfile(identity.profileId);
  return <Onboarding initialName={profile?.displayName ?? ""} />;
}

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="h-96 w-full max-w-xl rounded-[1.75rem] bg-white/60" aria-busy="true" />}>
      <Content />
    </Suspense>
  );
}
