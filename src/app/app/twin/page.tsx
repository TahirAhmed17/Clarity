import type { Metadata } from "next";
import { Suspense } from "react";
import { TwinExplorer } from "@/components/twin/twin-explorer";
import { Disclaimer, PageHeader } from "@/components/ui/primitives";
import { loadSnapshot } from "@/server/insights/snapshot";
import { loadPageData } from "@/server/session";
import { buildTimeline } from "@/server/timeline/service";
import { buildDigitalTwin } from "@/server/twin/digital-twin";
import { exploreScenario, SCENARIOS } from "@/server/twin/scenarios";

export const metadata: Metadata = { title: "Digital twin" };

async function TwinContent() {
  const { repo, profileId } = await loadPageData();
  const [snap, plan, timeline] = await Promise.all([loadSnapshot(repo, profileId), repo.getActivePlan(profileId), buildTimeline(repo, profileId)]);
  const today = new Date().toISOString().slice(0, 10);
  const twin = buildDigitalTwin({ ...snap, plan, timeline }, today);
  const scenarios = SCENARIOS.map((s) => exploreScenario(twin, s.id)!).filter(Boolean);
  return <TwinExplorer twin={twin} scenarios={scenarios} />;
}

export default function TwinPage() {
  return (
    <div>
      <PageHeader title="Your digital twin">
        One connected picture of what Clarity knows about you: measurements, the systems they belong to, what you&apos;ve told us, and how they link. It&apos;s a map of your records, not a medical simulation.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Connecting your records…</p>}>
        <TwinContent />
      </Suspense>
      <Disclaimer className="mt-10" />
    </div>
  );
}
