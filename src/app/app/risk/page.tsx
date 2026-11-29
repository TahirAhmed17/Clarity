import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { Badge, ButtonLink, Card, Disclaimer, PageHeader, RangeBadge } from "@/components/ui/primitives";
import { loadSnapshot } from "@/server/insights/snapshot";
import { assessBiologicalAge } from "@/server/preventive/biological-age";
import { detectChanges } from "@/server/preventive/changes";
import { ORGAN_AGE_STATUS } from "@/server/risk/organ-age";
import { assessRisk, type MethodStatus } from "@/server/risk/registry";
import { calculateClarityScore } from "@/server/score/clarity-score";
import { loadPageData } from "@/server/session";
import { buildTimeline } from "@/server/timeline/service";
import { buildDigitalTwin } from "@/server/twin/digital-twin";

export const metadata: Metadata = { title: "Risk and research" };

const METHOD_BADGE: Record<MethodStatus, string> = {
  verified_and_licensed: "Verified and licensed",
  equations_not_verified: "Equations not verified",
  licence_does_not_permit: "Licence doesn't permit use",
};

function Section({ id, title, intro, children }: { id: string; title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-heading`}>
      <h2 id={`${id}-heading`} className="font-display text-2xl tracking-tight text-ink">
        {title}
      </h2>
      {intro && <p className="mt-1 max-w-3xl text-sm text-ink-soft">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

async function RiskContent() {
  const { repo, profileId } = await loadPageData();
  const today = new Date().toISOString().slice(0, 10);
  const [snap, plan, timeline] = await Promise.all([loadSnapshot(repo, profileId), repo.getActivePlan(profileId), buildTimeline(repo, profileId)]);
  const risk = assessRisk(snap.profile, snap.biomarkers, today);
  const bio = assessBiologicalAge(snap.biomarkers, snap.profile.birthYear, today);
  const twin = buildDigitalTwin({ ...snap, plan, timeline }, today);
  const changes = detectChanges({ biomarkers: snap.biomarkers, wearables: snap.wearables, symptoms: snap.symptoms }, today);
  const notable = changes.labs.filter((l) => (l.kind === "crossed_range" || l.kind === "notable") && !l.stale);
  const flagged = calculateClarityScore(snap, today).flagged;

  return (
    <div className="space-y-12">
      <Card className={flagged.length ? "bg-coral-soft/60 ring-coral/40" : ""}>
        <h2 className="font-display text-2xl text-ink">Talk it through with a professional</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {flagged.length
            ? `${flagged.length} of your latest results are outside the lab's range (${flagged.map((f) => f.name).join(", ")}). A GP can look at them with your history, and can calculate a validated heart and circulation risk score with you, using measurements Clarity doesn't have.`
            : "A GP or practice nurse can calculate a validated heart and circulation risk score with you, using measurements Clarity doesn't have, such as blood pressure."}
        </p>
        <ButtonLink href="/app/doctor-summary" variant="soft" className="mt-4">
          Prepare a doctor-ready summary
        </ButtonLink>
      </Card>

      <Section id="tools" title="Validated risk tools" intro={risk.note}>
        <ul className="grid gap-4 lg:grid-cols-3">
          {risk.tools.map((t) => (
            <li key={t.tool.id}>
              <Card className="h-full" data-tool={t.tool.id}>
                <div className="flex flex-wrap gap-1.5">
                  <Badge tone="teal">Validated tool</Badge>
                  <Badge tone="neutral">Not calculated</Badge>
                  <Badge tone="coral">{METHOD_BADGE[t.tool.methodStatus]}</Badge>
                </div>
                <h3 className="mt-2 font-display text-xl text-ink">{t.tool.name}</h3>
                <p className="text-sm text-ink-soft">{t.tool.outcome}</p>
                <p className="mt-2 text-xs text-ink-faint">Built for: {t.tool.population}</p>
                <p className="mt-3 text-xs font-semibold text-ink">Why there&apos;s no number</p>
                <ul className="list-disc pl-5 text-xs text-ink-soft">
                  {t.reasons.map((r) => (
                    <li key={r}>{r}</li>
                  ))}
                </ul>
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer font-semibold text-teal-ink">Inputs ({t.inputs.filter((i) => i.status === "available").length} of {t.inputs.length} available)</summary>
                  <ul className="mt-1 space-y-0.5 text-ink-soft">
                    {t.inputs.map((i) => (
                      <li key={i.key}>
                        {i.label}: {i.status === "available" ? <span className="text-ink">{i.value}</span> : i.status === "not_collected" ? "not collected by Clarity" : "missing"}
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-ink-faint">{t.tool.oversight}</p>
                  <p className="mt-1 text-ink-faint">
                    {t.tool.citation}{" "}
                    <a className="text-teal-ink underline" href={`https://doi.org/${t.tool.doi}`} target="_blank" rel="noopener noreferrer">
                      doi:{t.tool.doi}
                    </a>
                  </p>
                </details>
              </Card>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-ink-faint">Registry {risk.version}.</p>
      </Section>

      <Section id="factors" title="Risk factors Clarity can see" intro="Shown instead of an estimate. Each is compared only with the range your lab printed.">
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            {risk.factors.length ? (
              <ul className="hairline">
                {risk.factors.map((f) => (
                  <li key={f.name} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span>
                      <span className="text-ink">{f.name}</span>
                      <span className="block text-xs text-ink-faint">
                        {f.observedOn} · lab range {f.refText ?? "not printed"}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-display text-lg text-ink">{f.value}</span>
                      <RangeBadge status={f.status} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">No cholesterol or blood sugar results yet.</p>
            )}
          </Card>
          <Card>
            <h3 className="font-semibold text-ink">Not collected by Clarity</h3>
            <p className="mt-1 text-sm text-ink-soft">Risk tools also use these. They&apos;re unknown here, not normal.</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {risk.notCollected.map((n) => (
                <li key={n}>
                  <Badge tone="neutral">{n}</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </Section>

      <Section id="organs" title="Organ intelligence and organ age" intro="Organ intelligence describes what was measured for each system. It never gives an organ score or an organ age.">
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <Card>
            <ul className="hairline text-sm">
              {twin.organSystems.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span className="text-ink">{s.name}</span>
                  <span className="flex flex-wrap gap-1.5">
                    <Badge tone={s.dataState === "none" ? "neutral" : "mist"}>{s.dataState === "none" ? "Not measured" : s.dataState === "complete" ? "Core markers measured" : "Partly measured"}</Badge>
                    {s.outsideRange > 0 && <Badge tone="coral">{s.outsideRange} outside range</Badge>}
                  </span>
                </li>
              ))}
            </ul>
            <Link href="/app/twin" className="mt-3 inline-block text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4">
              Explore in your digital twin
            </Link>
          </Card>
          <Card data-testid="organ-age">
            <div className="flex flex-wrap gap-1.5">
              <Badge tone="coral">Research</Badge>
              <Badge tone="neutral">Organ age not available</Badge>
            </div>
            <p className="mt-2 text-sm text-ink-soft">{ORGAN_AGE_STATUS.reason}</p>
            <p className="mt-2 text-xs text-ink-faint">
              Candidate reviewed: {ORGAN_AGE_STATUS.candidate.citation} Requires: {ORGAN_AGE_STATUS.candidate.requires}.
            </p>
          </Card>
        </div>
      </Section>

      <Section id="bioage" title="Biological age" intro="Experimental. History is shown only for estimates that were actually made.">
        <Card>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="coral">Experimental</Badge>
            <Badge tone="neutral">{bio.status === "not_eligible" ? "Not available for your data" : "Estimate withheld"}</Badge>
          </div>
          <p className="mt-2 text-sm text-ink-soft">{bio.reasons[0]}</p>
          <p className="mt-1 text-sm text-ink-soft">History: none. No estimate has ever been made, so there&apos;s nothing to chart.</p>
          <Link href="/app/preventive" className="mt-3 inline-block text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4">
            See the method and what&apos;s missing
          </Link>
        </Card>
      </Section>

      <Section id="trends" title="Longitudinal trends" intro="Changes larger than normal variation, judged against the lab's own range.">
        {notable.length ? (
          <ul className="space-y-2 text-sm">
            {notable.map((l) => (
              <li key={l.key} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-line">
                <span className="font-semibold text-ink">{l.name}: </span>
                <span className="text-ink-soft">{l.summary}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">No result moved by more than normal variation.</p>
        )}
      </Section>

      <Section id="scenarios" title="What-if scenarios" intro="Adjustable, educational scenarios that show your data, the assumption, the size of the change and the evidence, without predicting outcomes.">
        <ButtonLink href="/app/twin" variant="secondary">
          Open the scenarios
        </ButtonLink>
      </Section>

      <Disclaimer />
    </div>
  );
}

export default function RiskPage() {
  return (
    <div>
      <PageHeader title="Risk and research">
        What validated tools would need, what Clarity can and can&apos;t calculate, and why. Validated and experimental features are labelled differently. Nothing here is a diagnosis.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Checking eligibility…</p>}>
        <RiskContent />
      </Suspense>
    </div>
  );
}
