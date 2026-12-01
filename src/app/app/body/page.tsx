import type { Metadata } from "next";
import { Suspense } from "react";
import { BodyExplorer } from "@/components/body/body-explorer";
import { Disclaimer, PageHeader } from "@/components/ui/primitives";
import { getRetriever } from "@/server/evidence";
import { retrievedToRefs } from "@/server/evidence/refs";
import { loadPageData } from "@/server/session";
import { buildSystemInsights } from "@/server/systems/organ-systems";
import { detectChanges } from "@/server/preventive/changes";
import { ScenarioExplorer, WholeBodySignals } from "@/components/twin/twin-sections";
import { loadSnapshot } from "@/server/insights/snapshot";
import { buildTimeline } from "@/server/timeline/service";
import { buildDigitalTwin, nodeLabel, systemConnections } from "@/server/twin/digital-twin";
import { allScenarioViews } from "@/server/twin/scenarios";

export const metadata: Metadata = { title: "Organ & System Insights" };

async function SystemsContent() {
  const { repo, profileId } = await loadPageData();
  const today = new Date().toISOString().slice(0, 10);
  const [snap, plan, timeline] = await Promise.all([loadSnapshot(repo, profileId), repo.getActivePlan(profileId), buildTimeline(repo, profileId)]);
  const biomarkers = snap.biomarkers;
  // The digital twin is the single model behind the connections, whole-body signals and scenarios.
  const twin = buildDigitalTwin({ ...snap, plan, timeline }, today);
  const connections = systemConnections(twin);
  const associations = twin.relationships
    .filter((r) => r.kind === "observed_association")
    .map((r) => ({ from: nodeLabel(twin, r.from), to: nodeLabel(twin, r.to), ground: r.ground, basis: r.basis }));
  const insights = await buildSystemInsights(biomarkers, await getRetriever());
  // M5.2: the same deterministic change classification the Preventive page uses.
  const changes = Object.fromEntries(
    detectChanges({ biomarkers, wearables: [], symptoms: [] }, today)
      .labs.filter((l) => l.code)
      .map((l) => [l.code!, { kind: l.kind, summary: l.summary, basis: l.basis, stale: l.stale }]),
  );
  return (
    <>
      <BodyExplorer
        today={today}
        insights={insights.map(({ evidence, ...rest }) => ({
          ...rest,
          refs: retrievedToRefs(evidence),
          changes: Object.fromEntries(rest.measurements.filter((m) => changes[m.code]).map((m) => [m.code, changes[m.code]])),
          connections: connections[rest.system.id] ?? [],
        }))}
      />
      <div className="mt-12 space-y-12">
        <WholeBodySignals signals={twin.wearableSignals} associations={associations} />
        <ScenarioExplorer scenarios={allScenarioViews(twin)} />
      </div>
      <Disclaimer className="mt-10" />
    </>
  );
}

export default function BodyPage() {
  return (
    <div>
      <PageHeader title="Your body, system by system">
        Your digital twin: what was measured for each system, what changed, what&apos;s missing, and how it connects to what you&apos;ve told Clarity. It&apos;s a map of your records, not a medical simulation. No scores, and no diagnoses.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Loading systems…</p>}>
        <SystemsContent />
      </Suspense>
    </div>
  );
}
