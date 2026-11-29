import type { Metadata } from "next";
import { Suspense } from "react";
import { BodyExplorer } from "@/components/body/body-explorer";
import { Disclaimer, PageHeader } from "@/components/ui/primitives";
import { getRetriever } from "@/server/evidence";
import { retrievedToRefs } from "@/server/evidence/refs";
import { loadPageData } from "@/server/session";
import { buildSystemInsights } from "@/server/systems/organ-systems";
import { detectChanges } from "@/server/preventive/changes";

export const metadata: Metadata = { title: "Organ & System Insights" };

async function SystemsContent() {
  const { repo, profileId } = await loadPageData();
  const biomarkers = await repo.listBiomarkers(profileId);
  const today = new Date().toISOString().slice(0, 10);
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
        }))}
      />
      <Disclaimer className="mt-10" />
    </>
  );
}

export default function BodyPage() {
  return (
    <div>
      <PageHeader title="Your body, system by system">
        What your results say about each system: what was measured, what changed, and what&apos;s missing. No scores, and no diagnoses.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Loading systems…</p>}>
        <SystemsContent />
      </Suspense>
    </div>
  );
}
