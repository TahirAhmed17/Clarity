"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button, ProvenanceTag } from "@/components/ui/primitives";
import type { BmiResult } from "@/lib/bmi";
import type { ExtractedPersonalDetails, PersonalMeasurements } from "@/lib/domain";

type Key = "ageYears" | "heightCm" | "weightKg";
const FIELDS: { key: Key; label: string; unit: string; step: string; why: string }[] = [
  { key: "ageYears", label: "Age", unit: "years", step: "1", why: "Decides whether adult BMI ranges apply." },
  { key: "heightCm", label: "Height", unit: "cm", step: "0.1", why: "Needed with weight for BMI." },
  { key: "weightKg", label: "Weight", unit: "kg", step: "0.1", why: "Needed with height for BMI." },
];

/**
 * "Let's confirm a few details": shown right after a report is read (prefilled from the report) or
 * on Profile. Only confirmed values are saved; anything missing is shown as missing, never invented.
 */
export function PersonalDetailsReview({
  extracted,
  documentId,
  collectedOn,
  existing,
  onSaved,
}: {
  extracted: ExtractedPersonalDetails | null;
  documentId: string | null;
  collectedOn: string | null;
  existing?: PersonalMeasurements;
  onSaved?: (bmi: BmiResult) => void;
}) {
  const router = useRouter();
  const id = useId();
  const fromReport = (k: Key) => extracted?.[k] ?? null;
  const initial = (k: Key) => {
    const v = fromReport(k)?.value ?? existing?.[k]?.value;
    return v === undefined || v === null ? "" : String(k === "ageYears" ? Math.floor(v) : v);
  };
  const [values, setValues] = useState<Record<Key, string>>({ ageYears: initial("ageYears"), heightCm: initial("heightCm"), weightKg: initial("weightKg") });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<{ bmi: BmiResult; kept: string[] } | null>(null);

  const missing = FIELDS.filter((f) => !values[f.key]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    const entries = FIELDS.filter((f) => values[f.key] !== "").map((f) => {
      const value = Number(values[f.key]);
      const rep = fromReport(f.key);
      const unchanged = rep && Math.abs((f.key === "ageYears" ? Math.floor(rep.value) : rep.value) - value) < 1e-9;
      return unchanged ? { key: f.key, value: rep.value, source: "report" as const, documentId, recordedOn: collectedOn } : { key: f.key, value, source: "user" as const };
    });
    if (!entries.length) {
      setBusy(false);
      return setErr("Add at least one detail, or skip this for now.");
    }
    const r = await fetch("/api/profile/measurements", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entries }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (!r?.ok) return setErr(j?.error?.message ?? "Couldn't save your details.");
    setDone({ bmi: j.bmi, kept: j.kept ?? [] });
    onSaved?.(j.bmi);
    router.refresh();
  }

  if (done) {
    return (
      <div className="rounded-2xl bg-mint-soft/60 p-4" data-testid="personal-details-saved">
        <p className="font-semibold text-ink">Details saved.</p>
        <BmiLine bmi={done.bmi} />
        {done.kept.length > 0 && <p className="mt-1 text-sm text-ink-soft">Kept your newer {done.kept.map((k) => FIELDS.find((f) => f.key === k)!.label.toLowerCase()).join(" and ")}: this report is older than what you&apos;d already saved.</p>}
      </div>
    );
  }

  return (
    <form onSubmit={save} className="rounded-2xl bg-white p-5 ring-1 ring-line" data-testid="personal-details">
      <h3 className="font-display text-xl text-ink">Let&apos;s confirm a few details before personalising your results.</h3>
      <p className="mt-1 text-sm text-ink-soft">
        {missing.length === 0 ? "Check what was read from your report, and correct anything that's wrong." : `${missing.map((m) => m.label).join(" and ")} ${missing.length === 1 ? "isn't" : "aren't"} on your report. Add ${missing.length === 1 ? "it" : "them"} if you'd like a BMI; everything else works without ${missing.length === 1 ? "it" : "them"}.`}
      </p>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {FIELDS.map((f) => {
          const rep = fromReport(f.key);
          return (
            <label key={f.key} htmlFor={`${id}-${f.key}`} className="block text-sm font-medium text-ink">
              {f.label} <span className="font-normal text-ink-faint">({f.unit})</span>
              <input
                id={`${id}-${f.key}`}
                type="number"
                inputMode="decimal"
                step={f.step}
                min={0}
                value={values[f.key]}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                className="mt-1 w-full rounded-xl bg-canvas px-3 py-2 text-ink ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink"
              />
              <span className="mt-1 block text-xs font-normal text-ink-faint">
                {rep ? <>From your report: &ldquo;{rep.raw}&rdquo;</> : values[f.key] ? "Entered by you" : <span className="text-coral-ink">Missing. {f.why}</span>}
              </span>
            </label>
          );
        })}
      </div>
      {extracted && extracted.ambiguous.length > 0 && (
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">
          {extracted.ambiguous.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
      {err && (
        <p role="alert" className="mt-3 text-sm text-coral-ink">
          {err}
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={busy}>
          {busy ? "Saving…" : "Confirm details"}
        </Button>
        {extracted && (extracted.ageYears || extracted.heightCm || extracted.weightKg) && <ProvenanceTag kind="extracted" />}
      </div>
    </form>
  );
}

/** One line of BMI state: the value with its limits, or exactly what's missing. */
export function BmiLine({ bmi }: { bmi: BmiResult }) {
  if (bmi.status === "calculated") {
    return (
      <p className="mt-1 text-sm text-ink" data-testid="bmi">
        <span className="font-semibold">BMI {bmi.display}</span>
        {bmi.group === "adult" ? ` · ${bmi.category} (adult range)` : ""}
        <span className="text-ink-soft"> · calculated from your height and weight. {bmi.note}</span>
      </p>
    );
  }
  return (
    <p className="mt-1 text-sm text-ink-soft" data-testid="bmi">
      {bmi.status === "not_applicable" ? bmi.note : `BMI not calculated. ${bmi.note}`}
    </p>
  );
}
