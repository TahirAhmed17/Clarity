import Link from "next/link";
import { BmiLine } from "@/components/features/personal-details";
import { Badge } from "@/components/ui/primitives";
import { BMI_SOURCES, type BmiResult } from "@/lib/bmi";
import type { PersonalMeasurements } from "@/lib/domain";

const ROWS = [
  { key: "ageYears", label: "Age", fmt: (v: number) => `${Math.floor(v)} years` },
  { key: "heightCm", label: "Height", fmt: (v: number) => `${Math.round(v * 10) / 10} cm` },
  { key: "weightKg", label: "Weight", fmt: (v: number) => `${Math.round(v * 10) / 10} kg` },
] as const;

/** Results: the personal context behind personalised steps, with where each value came from. */
export function AboutYou({ measurements, bmi, birthYear, docName }: { measurements: PersonalMeasurements; bmi: BmiResult; birthYear: number | null; docName: Map<string, string> }) {
  return (
    <section className="rounded-[1.5rem] bg-white p-5 ring-1 ring-line sm:p-6" data-testid="about-you">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl text-ink">About you</h2>
        <Link href="/app/profile" className="text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4">
          Update details
        </Link>
      </div>
      <dl className="mt-4 grid gap-4 sm:grid-cols-3">
        {ROWS.map((r) => {
          const m = measurements[r.key];
          const fromBirthYear = r.key === "ageYears" && !m && birthYear;
          return (
            <div key={r.key}>
              <dt className="text-sm text-ink-soft">{r.label}</dt>
              <dd className="font-semibold text-ink">{m ? r.fmt(m.value) : fromBirthYear ? `About ${new Date().getFullYear() - birthYear} years` : <span className="font-normal text-coral-ink">Not added</span>}</dd>
              <dd className="text-xs text-ink-faint">
                {m
                  ? m.source === "report"
                    ? `From ${m.documentId && docName.get(m.documentId) ? docName.get(m.documentId) : "your report"}${m.recordedOn ? `, ${m.recordedOn}` : ""}`
                    : `Entered by you${m.recordedOn ? `, ${m.recordedOn}` : ""}`
                  : fromBirthYear
                    ? "From your year of birth"
                    : ""}
              </dd>
            </div>
          );
        })}
      </dl>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {bmi.status === "calculated" && <Badge tone="mist">Calculated, not read from a report</Badge>}
      </div>
      <BmiLine bmi={bmi} />
      <p className="mt-2 text-xs text-ink-faint">
        BMI references:{" "}
        {BMI_SOURCES.map((s, i) => (
          <span key={s.url}>
            {i > 0 && " · "}
            <a href={s.url} className="underline underline-offset-2" rel="noreferrer" target="_blank">
              {s.label}
            </a>
          </span>
        ))}
      </p>
    </section>
  );
}
