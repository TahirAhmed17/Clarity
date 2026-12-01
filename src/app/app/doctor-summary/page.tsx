import type { Metadata } from "next";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { PrintButton } from "@/components/features/print-button";
import { HEALTH_DISCLAIMER } from "@/lib/constants";
import { bmiFor } from "@/lib/bmi";
import { loadPageData } from "@/server/session";
import { buildDoctorSummary, type DoctorSummary } from "@/server/summary/doctor-summary";

export const metadata: Metadata = { title: "Doctor-ready summary" };

const REVIEW_TEXT: Record<DoctorSummary["reviews"][number]["status"], string> = {
  pending: "Pending review",
  approved: "Approved",
  changed: "Changed",
  rejected: "Not recommended",
};
const STATUS_TEXT = { pending: "To do", completed: "Done", skipped: "Skipped" } as const;

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="break-inside-avoid">
      <h2 className="border-b border-ink/20 pb-0.5 text-[11pt] font-semibold tracking-wide text-ink uppercase">
        {title}
        {note && <span className="ml-2 text-[8.5pt] font-normal tracking-normal text-ink-faint normal-case">{note}</span>}
      </h2>
      <div className="mt-1.5">{children}</div>
    </section>
  );
}

function SummaryDocument({ s, question, body }: { s: DoctorSummary; question: string | null; body: string | null }) {
  const latestReport = s.documents.filter((d) => d.kind === "Blood report").sort((a, b) => (b.collectedOn ?? "").localeCompare(a.collectedOn ?? ""))[0];
  return (
    <article className="doctor-summary mx-auto max-w-[190mm] space-y-3 bg-white p-6 text-[9.5pt] leading-snug text-ink ring-1 ring-line sm:p-8 print:p-0 print:ring-0">
      <header className="grid grid-cols-[1fr_auto] items-start gap-4 border-b-2 border-ink pb-2">
        <div>
          <p className="font-display text-[18pt] leading-tight">Health summary for my appointment</p>
          <p className="text-ink-soft">
            {s.profile.displayName}
            {s.profile.birthYear ? `, born ${s.profile.birthYear}` : ""} · prepared {s.preparedOn}
            {latestReport ? ` · latest report collected ${latestReport.collectedOn ?? "date not given"}` : ""}
          </p>
        </div>
        <div className="max-w-[62mm] text-right text-[8pt] text-ink-soft">
          <p className="font-semibold text-ink">Prepared with Clarity</p>
          <p>For discussion. Not a diagnosis or a treatment plan.</p>
          {s.profile.synthetic && <p className="font-semibold text-coral-ink">SYNTHETIC DEMO DATA — not a real person</p>}
        </div>
      </header>

      {question && (
        <Section title="My question for the doctor" note="Written by me; Clarity doesn't advise on medication or treatment">
          <p className="text-[10.5pt] font-semibold" data-testid="doctor-question">&ldquo;{question}&rdquo;</p>
        </Section>
      )}
      {body && (
        <p className="text-ink-soft" data-testid="doctor-body">
          {body}
        </p>
      )}

      <Section title="Results outside the lab's range" note="Values, units and ranges exactly as the lab printed them">
        {s.flagged.length === 0 ? (
          <p>None of the latest results are outside the ranges the lab printed.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <thead className="text-[8.5pt] text-ink-soft">
              <tr className="border-b border-ink/15">
                <th className="py-0.5 pr-2 font-semibold">Test</th>
                <th className="py-0.5 pr-2 font-semibold">Result</th>
                <th className="py-0.5 pr-2 font-semibold">Lab range</th>
                <th className="py-0.5 pr-2 font-semibold">Earlier</th>
                <th className="py-0.5 pr-2 font-semibold">Date</th>
                <th className="py-0.5 font-semibold">Source</th>
              </tr>
            </thead>
            <tbody>
              {s.flagged.map((f) => (
                <tr key={f.name} className="border-b border-ink/10 align-top">
                  <td className="py-0.5 pr-2 font-semibold">{f.name}</td>
                  <td className="py-0.5 pr-2">
                    <span className="font-semibold">{f.result}</span> <span className="text-coral-ink">({f.direction.toLowerCase()})</span>
                    {f.correctedByUser && <span className="block text-[8pt] text-ink-soft">value corrected by me</span>}
                  </td>
                  <td className="py-0.5 pr-2">{f.range}</td>
                  <td className="py-0.5 pr-2 text-[8.5pt]">{f.previous ?? "—"}</td>
                  <td className="py-0.5 pr-2 whitespace-nowrap">{f.observedOn ?? "undated"}</td>
                  <td className="py-0.5 text-[8.5pt] break-all">{f.source.replace(/^From /, "")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {s.withinRange.length > 0 && (
          <p className="mt-1.5 text-[8.5pt] text-ink-soft">
            <span className="font-semibold text-ink">Within the lab&apos;s range ({s.withinRange.length}):</span>{" "}
            {s.withinRange.map((r) => `${r.name} ${r.result}`).join(" · ")}
          </p>
        )}
        {s.notCompared.length > 0 && (
          <p className="mt-1 text-[8.5pt] text-ink-soft">
            <span className="font-semibold text-ink">Not compared:</span> {s.notCompared.map((r) => `${r.name} ${r.result} (${r.reason})`).join(" · ")}
          </p>
        )}
      </Section>

      <div className="grid grid-cols-2 gap-4">
        <Section title="Symptoms" note="Self-reported, not measured">
          {s.symptoms.length ? (
            <ul className="list-disc pl-4">
              {s.symptoms.map((x) => (
                <li key={x.description}>
                  {x.description}
                  <span className="text-ink-soft">
                    {x.startedOn ? ` — since ${x.startedOn}` : ""}
                    {x.severity ? `, severity ${x.severity}/5` : ""}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">None recorded.</p>
          )}
        </Section>
        <Section title="My goals" note="Self-reported">
          {s.profile.goals.length ? (
            <ul className="list-disc pl-4">
              {s.profile.goals.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">None recorded.</p>
          )}
        </Section>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <Section title="My current plan" note={s.plan ? `from ${s.plan.planDate}, chosen by Clarity's rules` : undefined}>
          {s.plan ? (
            <ul className="list-disc pl-4">
              {s.plan.actions.map((a) => (
                <li key={a.title}>
                  {a.primary && <span className="font-semibold">Next move: </span>}
                  {a.title} <span className="text-ink-soft">({STATUS_TEXT[a.status]})</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">No plan created yet.</p>
          )}
        </Section>
        <Section title="Supplement review" note="SIMULATED in this demo — not a real clinician">
          {s.reviews.length ? (
            <ul className="list-disc pl-4">
              {s.reviews.map((r) => (
                <li key={r.name + r.status}>
                  <span className="font-semibold">{r.name}</span>: {REVIEW_TEXT[r.status]}
                  {r.simulated ? " (simulated)" : ""}
                  {r.dose ? ` — dose set by reviewer: ${r.dose}` : ""}
                  {r.note ? ` — note: ${r.note}` : ""}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-ink-soft">No supplement categories suggested or reviewed.</p>
          )}
        </Section>
      </div>

      <Section title="Records and sources" note="Files are this person's uploads; sources are curated public health pages Clarity cites">
        <p className="text-[8.5pt]">
          <span className="font-semibold">Records used: </span>
          {s.documents.length ? s.documents.map((d) => `${d.kind} ${d.filename}${d.collectedOn ? ` (${d.collectedOn})` : ""}`).join(" · ") : "no files uploaded"}
        </p>
        {s.sources.length > 0 && (
          <ol className="mt-1 list-decimal gap-x-6 pl-4 text-[7.5pt] leading-tight text-ink-soft sm:columns-2 print:columns-2">
            {s.sources.map((r) => (
              <li key={r.url} className="mb-0.5 break-inside-avoid">
                <span className="text-ink">{r.title}</span>, {r.publisher}. <span className="break-words">{r.url.replace(/^https:\/\//, "").replace(/\//g, "/\u200B") /* break long URLs only after a slash */}</span>
              </li>
            ))}
          </ol>
        )}
      </Section>

      <footer className="border-t border-ink/20 pt-1.5 text-[8pt] text-ink-soft">
        {HEALTH_DISCLAIMER} Clarity compares results only with the range printed by the lab; a result not listed was not measured, which is not the same as normal.
      </footer>
    </article>
  );
}

async function SummaryContent({ searchParams }: { searchParams: Promise<{ question?: string | string[] }> }) {
  const { repo, profileId } = await loadPageData();
  const [s, measurements, params] = await Promise.all([buildDoctorSummary(repo, profileId), repo.getMeasurements(profileId), searchParams]);
  const question = typeof params.question === "string" && params.question.trim() ? params.question.trim().slice(0, 300) : null;
  const bmi = bmiFor(measurements, s.profile.birthYear);
  const parts = [
    measurements.heightCm ? `Height ${Math.round(measurements.heightCm.value * 10) / 10} cm` : null,
    measurements.weightKg ? `weight ${Math.round(measurements.weightKg.value * 10) / 10} kg${measurements.weightKg.recordedOn ? ` (${measurements.weightKg.recordedOn})` : ""}` : null,
    bmi.status === "calculated" ? `BMI ${bmi.display} (calculated${bmi.group === "adult" ? `; adult range ${bmi.category.toLowerCase()}` : "; age-appropriate interpretation not available"})` : null,
  ].filter(Boolean);
  return <SummaryDocument s={s} question={question} body={parts.length ? `Measurements: ${parts.join(", ")}.` : null} />;
}

export default function DoctorSummaryPage({ searchParams }: { searchParams: Promise<{ question?: string | string[] }> }) {
  return (
    <div>
      <div data-print-hide className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl tracking-tight text-ink sm:text-4xl">Doctor-ready summary</h1>
          <p className="mt-2 max-w-2xl text-ink-soft">One page to take to an appointment: what&apos;s outside the lab&apos;s range, what you&apos;ve noticed, and your plan. It rearranges your records; it doesn&apos;t interpret them.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/app/plan" className="inline-flex h-11 items-center rounded-full px-5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-white">
            Back to plan
          </Link>
          <PrintButton />
        </div>
      </div>
      <Suspense fallback={<div className="mx-auto h-[60vh] max-w-[190mm] animate-pulse bg-white ring-1 ring-line" aria-busy="true" />}>
        <SummaryContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
