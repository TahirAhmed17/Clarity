import type { Metadata } from "next";
import { Suspense } from "react";
import { ClarityScoreCard } from "@/components/features/clarity-score-card";
import { Companion } from "@/components/features/companion";
import { TodaysThreeCard } from "@/components/features/todays-three";
import { mediaAvailability } from "@/server/ai/media";
import { todaysThree } from "@/server/today/todays-three";
import { loadSnapshot } from "@/server/insights/snapshot";
import { activeDays, calculateClarityScore, scoreTrend } from "@/server/score/clarity-score";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Home" };

function greetingFor(name: string) {
  const first = name.split(/[\s(]/)[0];
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${first}.`;
}

async function HomeContent({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { repo, profileId, env } = await loadPageData();
  const [snap, messages, params, measurements] = await Promise.all([loadSnapshot(repo, profileId), repo.listMessages(profileId), searchParams, repo.getMeasurements(profileId)]);
  const q = typeof params.q === "string" ? params.q.slice(0, 500) : null;
  // Deterministic, calculated on read from the same snapshot the companion uses (no AI involved).
  const today = new Date().toISOString().slice(0, 10);
  const score = calculateClarityScore(snap, today);
  return (
    <Companion
      initialMessages={messages.slice(-12)}
      greeting={greetingFor(snap.profile.displayName)}
      initialQuestion={q}
      media={mediaAvailability(env).ok}
      afterHero={
        <div className="space-y-4">
          <TodaysThreeCard data={todaysThree(snap, measurements)} />
          <ClarityScoreCard result={score} trend={scoreTrend(snap, today)} activeDays={activeDays(snap.history, today)} showFlags={false} />
        </div>
      }
    />
  );
}

export default function HomePage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return (
    <Suspense fallback={<div className="h-64" aria-busy="true" />}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}
