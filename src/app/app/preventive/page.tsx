import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { EvidenceList } from "@/components/features/evidence-list";
import { Badge, ButtonLink, Card, Disclaimer, PageHeader, ProvenanceTag, TidePanel } from "@/components/ui/primitives";
import { OrganAgeCard, RiskFactors, RiskTools } from "@/components/preventive/risk-sections";
import { loadSnapshot } from "@/server/insights/snapshot";
import { assessRisk } from "@/server/risk/registry";
import type { LabChange, WearableChange } from "@/server/preventive/changes";
import { buildPreventiveView } from "@/server/preventive/dashboard";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Preventive insights" };

const LAB_BADGE: Record<LabChange["kind"], { text: string; tone: "coral" | "lime" | "neutral" | "mist" }> = {
  crossed_range: { text: "Moved across the lab's range", tone: "coral" },
  notable: { text: "Notable change", tone: "mist" },
  small: { text: "Small change", tone: "neutral" },
  not_comparable: { text: "Can't compare", tone: "neutral" },
  single_measurement: { text: "Measured once", tone: "neutral" },
};
const WEAR_BADGE: Record<WearableChange["kind"], { text: string; tone: "mist" | "neutral" }> = {
  notable: { text: "Notable change", tone: "mist" },
  small: { text: "Within your usual range", tone: "neutral" },
  insufficient_data: { text: "Not enough data", tone: "neutral" },
  stale: { text: "Data too old", tone: "neutral" },
};

function Section({ id, title, intro, children }: { id?: string; title: string; intro?: ReactNode; children: ReactNode }) {
  // HTML ids can't contain spaces (aria-labelledby splits on them), so derive a slug.
  const headingId = `${id ?? title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-heading`;
  return (
    <section id={id} aria-labelledby={headingId} className="scroll-mt-24">
      <h2 id={headingId} className="font-display text-2xl tracking-tight text-ink">
        {title}
      </h2>
      {intro && <p className="mt-1 max-w-3xl text-sm text-ink-soft">{intro}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function LabRow({ l }: { l: LabChange }) {
  const b = LAB_BADGE[l.kind];
  return (
    <li className="py-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-ink">{l.name}</span>
        <span className="flex flex-wrap gap-1.5">
          <Badge tone={b.tone}>{b.text}</Badge>
          {l.stale && <Badge tone="neutral">Older than a year</Badge>}
        </span>
      </div>
      <p className="mt-1 text-sm text-ink-soft">{l.summary}</p>
      <p className="mt-0.5 text-xs text-ink-faint">{l.basis}</p>
    </li>
  );
}

async function PreventiveContent() {
  const { repo, profileId } = await loadPageData();
  const [snap, notes] = await Promise.all([loadSnapshot(repo, profileId), repo.listTimelineNotes(profileId)]);
  const today = new Date().toISOString().slice(0, 10);
  const v = buildPreventiveView(snap, notes, today);
  const risk = assessRisk(snap.profile, snap.biomarkers, today);
  const bigLabs = v.changes.labs.filter((l) => l.kind === "crossed_range" || l.kind === "notable");
  const otherLabs = v.changes.labs.filter((l) => l.kind !== "crossed_range" && l.kind !== "notable");
  const bio = v.biologicalAge;

  return (
    <div className="space-y-12">
      {v.flaggedCount > 0 && (
        <p className="rounded-2xl bg-coral-soft px-4 py-3 text-sm text-coral-ink">
          {v.flaggedCount} of your latest results {v.flaggedCount === 1 ? "is" : "are"} outside the lab&apos;s range. That&apos;s covered on{" "}
          <Link href="/app" className="font-semibold underline">
            Home
          </Link>{" "}
          and in{" "}
          <Link href="/app/insights" className="font-semibold underline">
            Insights
          </Link>
          . Nothing on this page replaces talking it through with a professional: a GP can also calculate a validated heart and circulation risk score with you.{" "}
          <Link href="/app/doctor-summary" className="font-semibold underline">
            Prepare a doctor-ready summary
          </Link>
          .
        </p>
      )}

      <Section title="Worth your attention" intro="Up to five things that moved more than normal variation, or patterns that stood out in your own data. Everything else is further down.">
        {v.top.length ? (
          <ul className="grid gap-4 md:grid-cols-2">
            {v.top.map((t) => (
              <li key={t.title + t.kind}>
                <Card className="h-full">
                  <div className="mb-2 flex flex-wrap gap-1.5">
                    <Badge tone={t.kind === "lab_crossed" ? "coral" : t.kind === "pattern" ? "lime" : "mist"}>
                      {t.kind === "lab_crossed" ? "Across the lab's range" : t.kind === "lab_notable" ? "Lab change" : t.kind === "wearable_notable" ? "Wearable change" : "Pattern"}
                    </Badge>
                    <ProvenanceTag kind={t.provenance} />
                  </div>
                  <h3 className="font-semibold text-ink">{t.title}</h3>
                  <p className="mt-1 text-sm text-ink-soft">{t.detail}</p>
                </Card>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-2xl border border-dashed border-line bg-white p-5 text-sm text-ink-soft">
            Nothing has changed enough to highlight. That isn&apos;t the same as nothing to know: see what&apos;s missing below.
          </p>
        )}
      </Section>

      <TidePanel>
        <p className="text-sm font-medium text-teal-ink">Your next move</p>
        <h2 className="mt-1 font-display text-3xl leading-tight text-ink">{v.nextMove.title}</h2>
        <p className="mt-1 max-w-2xl text-sm text-ink-soft">{v.nextMove.detail}</p>
        {v.nextMove.reasons.length > 0 && <p className="mt-2 text-xs text-ink-faint">Why: {v.nextMove.reasons.join("; ")}.</p>}
        <ButtonLink href="/app/plan" variant="soft" className="mt-4">
          Open my plan
        </ButtonLink>
      </TidePanel>

      <Section title="What changed" intro={`Each change is judged against a stated yardstick (method ${v.changes.methodVersion}). Clarity says how much something moved, not whether it's good or bad.`}>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <h3 className="font-semibold text-ink">Lab results</h3>
            {bigLabs.length ? (
              <ul className="hairline">
                {bigLabs.map((l) => (
                  <LabRow key={l.key} l={l} />
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">No result moved by more than normal variation.</p>
            )}
            {otherLabs.length > 0 && (
              <details className="mt-3 text-sm">
                <summary className="cursor-pointer font-semibold text-teal-ink">
                  {otherLabs.length} smaller, single or not comparable result{otherLabs.length === 1 ? "" : "s"}
                </summary>
                <ul className="hairline mt-1">
                  {otherLabs.map((l) => (
                    <LabRow key={l.key} l={l} />
                  ))}
                </ul>
              </details>
            )}
          </Card>
          <div className="space-y-6">
            <Card>
              <h3 className="font-semibold text-ink">Wearable data</h3>
              <ul className="hairline">
                {v.changes.wearables.map((w) => (
                  <li key={w.metric} className="py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink">{w.label}</span>
                      <Badge tone={WEAR_BADGE[w.kind].tone}>{WEAR_BADGE[w.kind].text}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-ink-soft">{w.summary}</p>
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-ink-faint">{v.changes.wearables[0]?.basis}</p>
            </Card>
            <Card>
              <h3 className="font-semibold text-ink">Things you told us</h3>
              {v.changes.events.length ? (
                <ul className="mt-2 space-y-1.5 text-sm text-ink-soft">
                  {v.changes.events.slice(0, 6).map((e) => (
                    <li key={e.on + e.title} className="flex flex-wrap justify-between gap-2">
                      <span>{e.title}</span>
                      <span className="text-ink-faint">{e.on}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-ink-soft">No symptoms or goal changes recorded.</p>
              )}
              <div className="mt-2">
                <ProvenanceTag kind="user_provided" />
              </div>
            </Card>
          </div>
        </div>
      </Section>

      <Section id="patterns" title="Patterns in your data" intro={v.patterns.note}>
        <ul className="grid gap-4 md:grid-cols-2">
          {v.patterns.results.map((r) => (
            <li key={r.id}>
              <Card className="h-full">
                <div className="mb-2 flex flex-wrap items-center gap-1.5">
                  <Badge tone={r.status === "candidate" ? "lime" : "neutral"}>
                    {r.status === "candidate" ? `${r.strength === "strong" ? "Strong" : "Moderate"} pattern` : r.status === "insufficient_data" ? "Not enough data" : "No clear pattern"}
                  </Badge>
                  <ProvenanceTag kind="calculated" />
                </div>
                <h3 className="font-semibold text-ink">
                  {r.xLabel.charAt(0).toUpperCase() + r.xLabel.slice(1)} and {r.yLabel}
                </h3>
                <p className="mt-1 text-sm text-ink-soft">{r.statement}</p>
                {r.rho !== null && (
                  <p className="mt-1 text-xs text-ink-faint">
                    n = {r.n} days · ρ = {r.rho.toFixed(2)} · p = {r.pAdjusted} after correcting for {v.patterns.results.filter((x) => x.n >= 14).length} comparisons
                  </p>
                )}
                {v.patterns.evidence[r.id]?.length > 0 && (
                  <div className="mt-3 border-t border-line pt-3">
                    <EvidenceList items={v.patterns.evidence[r.id]} title="Published guidance on this topic (not about your data)" />
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
        <ul className="mt-3 list-disc pl-5 text-xs text-ink-faint">
          {v.patterns.notAnalysed.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </Section>

      <Section id="risk-tools" title="Validated risk tools" intro={risk.note}>
        <RiskTools risk={risk} />
      </Section>

      <Section id="risk-factors" title="Risk factors Clarity can see" intro="Shown instead of an estimate. Each is compared only with the range your lab printed.">
        <RiskFactors risk={risk} />
      </Section>

      <Section id="age-estimates" title="Age estimates" intro="Experimental and research modules. Clarity only shows an estimate when a documented, verified method fits your data. Right now neither shows a number, and there's no history because none was ever made.">
        <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="coral">Experimental</Badge>
            <Badge tone="neutral">{bio.status === "not_eligible" ? "Not available for your data" : "Inputs complete · estimate withheld"}</Badge>
          </div>
          <p className="mt-3 font-display text-2xl text-ink">No biological age shown</p>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-soft">
            {bio.reasons.map((r) => (
              <li key={r}>{r}</li>
            ))}
          </ul>
          <details className="mt-4 text-sm">
            <summary className="cursor-pointer font-semibold text-teal-ink">What the method needs, and what Clarity has</summary>
            <table className="mt-2 w-full text-left text-sm">
              <thead className="text-xs text-ink-faint">
                <tr>
                  <th className="py-1 pr-3 font-semibold">Marker</th>
                  <th className="py-1 pr-3 font-semibold">Your latest</th>
                  <th className="py-1 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {bio.inputs.map((i) => (
                  <tr key={i.label} className="border-t border-line">
                    <td className="py-1.5 pr-3 text-ink">{i.label}</td>
                    <td className="py-1.5 pr-3 text-ink-soft">{i.found ? `${i.found.valueText} ${i.found.unit ?? ""} (${i.found.observedOn})` : "—"}</td>
                    <td className="py-1.5 text-ink-soft">{i.issue ?? "Usable"}</td>
                  </tr>
                ))}
                <tr className="border-t border-line">
                  <td className="py-1.5 pr-3 text-ink">Age</td>
                  <td className="py-1.5 pr-3 text-ink-soft">{bio.age.years ?? "—"}</td>
                  <td className="py-1.5 text-ink-soft">{bio.age.note}</td>
                </tr>
              </tbody>
            </table>
            <p className="mt-3 font-semibold text-ink">Method: {bio.method.name}</p>
            <ul className="mt-1 list-disc pl-5 text-ink-soft">
              {bio.method.references.map((r) => (
                <li key={r.url}>
                  {r.citation}{" "}
                  <a className="text-teal-ink underline" href={r.url} target="_blank" rel="noopener noreferrer">
                    {r.url.replace("https://", "")}
                  </a>{" "}
                  ({r.licence})
                </li>
              ))}
            </ul>
            <p className="mt-3 font-semibold text-ink">Limitations</p>
            <ul className="mt-1 list-disc pl-5 text-ink-soft">
              {bio.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </details>
        </Card>
        <OrganAgeCard />
        </div>
      </Section>

      <Section title="Information that would help" intro="Adding these would make the picture more complete. Anything not measured is unknown, not normal.">
        {v.missing.length ? (
          <ul className="space-y-2">
            {v.missing.map((m) => (
              <li key={m.label} className="rounded-2xl bg-white px-4 py-3 text-sm ring-1 ring-line">
                <span className="font-semibold text-ink">{m.label}</span>
                <span className="block text-ink-soft">{m.why}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-ink-soft">Nothing obvious is missing.</p>
        )}
      </Section>

      <Disclaimer />
    </div>
  );
}

export default function PreventivePage() {
  return (
    <div>
      <PageHeader title="Preventive insights">
        What changed, patterns in your own data, and what&apos;s still unknown. Calculated by rules from your records; nothing here is a diagnosis.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Working through your history…</p>}>
        <PreventiveContent />
      </Suspense>
    </div>
  );
}
