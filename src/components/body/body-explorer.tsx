"use client";

import Link from "next/link";
import { useState } from "react";
import { Sparkline } from "@/components/charts/sparkline";
import { EvidenceList, type EvidenceRef } from "@/components/features/evidence-list";
import { Badge, RangeBadge } from "@/components/ui/primitives";
import type { SystemId } from "@/data/evidence/catalogue";
import type { LabChangeKind } from "@/server/preventive/changes";
import type { LabelledRelationship } from "@/server/twin/digital-twin";
import { ConnectionList } from "@/components/twin/twin-sections";
import type { SystemInsight } from "@/server/systems/organ-systems";

/** Evidence is resolved to display references on the server, so the corpus never ships to the browser. */
export type SystemView = Omit<SystemInsight, "evidence"> & {
  refs: EvidenceRef[];
  /** M5.2 classification of each marker's latest change, keyed by code. */
  changes: Record<string, { kind: LabChangeKind; summary: string; basis: string; stale: boolean }>;
  /** Digital twin: how this system's markers connect to the person's symptoms, goals and plan. */
  connections: LabelledRelationship[];
};

const CHANGE_LABEL: Record<LabChangeKind, string> = {
  crossed_range: "Moved across the lab's range",
  notable: "Notable change",
  small: "Small change",
  not_comparable: "Can't compare",
  single_measurement: "Measured once",
};
import { BodyMap } from "./body-map";

const STATE_LABEL = { none: "Not enough data", partial: "Partly measured", complete: "Core markers measured" } as const;

export function BodyExplorer({ insights, today }: { insights: SystemView[]; today: string }) {
  const initial = insights.find((s) => s.outsideRangeCount > 0) ?? insights.find((s) => s.dataState !== "none") ?? insights[0];
  const [selected, setSelected] = useState<SystemId>(initial.system.id);
  const s = insights.find((x) => x.system.id === selected)!;
  const corePrimary = s.measurements.filter((m) => m.role === "primary").length + s.missing.filter((m) => m.role === "primary").length;
  const measuredPrimary = s.measurements.filter((m) => m.role === "primary").length;
  const latestOn = s.measurements.map((m) => m.history.latest.observedOn).filter((d): d is string => !!d).sort().at(-1) ?? null;
  const ageDays = latestOn ? Math.round((Date.parse(today) - Date.parse(latestOn)) / 86_400_000) : null;
  const reports = new Set(s.measurements.flatMap((m) => m.history.points.map((p) => p.observedOn))).size;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(280px,420px)_1fr] lg:items-start">
      <div className="mx-auto w-full max-w-[380px] lg:sticky lg:top-20 lg:max-w-none">
        <BodyMap
          systems={insights.map((i) => ({ id: i.system.id, name: i.system.name, outsideRangeCount: i.outsideRangeCount, dataState: i.dataState }))}
          selected={selected}
          onSelect={setSelected}
        />
      </div>

      <section aria-live="polite" aria-labelledby="system-title" className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={s.dataState === "none" ? "neutral" : "mist"}>{STATE_LABEL[s.dataState]}</Badge>
          {s.outsideRangeCount > 0 && <Badge tone="coral">{s.summary}</Badge>}
        </div>
        <h2 id="system-title" className="mt-2 font-display text-4xl tracking-tight text-ink">
          {s.system.name}
        </h2>
        <p className="mt-2 max-w-xl text-ink-soft">{s.system.description}</p>

        <div className="mt-4 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
          <div className="min-w-48">
            <p className="text-ink-faint">Core markers measured</p>
            <p className="font-semibold text-ink">
              {measuredPrimary} of {corePrimary}
            </p>
            <span className="mt-1 block h-1.5 w-48 overflow-hidden rounded-full bg-stone" aria-hidden="true">
              <span className="block h-full rounded-full bg-chart-mark" style={{ width: `${corePrimary ? (measuredPrimary / corePrimary) * 100 : 0}%` }} />
            </span>
          </div>
          <div>
            <p className="text-ink-faint">Latest results</p>
            <p className="font-semibold text-ink">{latestOn ? `${latestOn} (${ageDays} days ago)` : "None yet"}</p>
          </div>
        </div>

        {s.measurements.length > 0 ? (
          <ul className="hairline mt-6 rounded-[var(--radius-card)] bg-white px-5 ring-1 ring-line">
            {s.measurements.map((m) => {
              const ch = s.changes[m.code];
              const plot = m.history.points.filter((p) => p.canonicalValue !== null && p.observedOn).map((p) => ({ date: p.observedOn!, value: p.canonicalValue!, label: `${p.canonicalValue} ${p.canonicalUnit ?? ""}`.trim() }));
              return (
                <li key={m.code}>
                  <details className="group py-3">
                    <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
                      <span className="text-ink">
                        <span aria-hidden="true" className="mr-1.5 inline-block text-ink-faint transition-transform group-open:rotate-90">›</span>
                        {m.history.name}
                        {m.role === "supporting" && <span className="ml-1.5 text-xs text-ink-faint">supporting</span>}
                      </span>
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-xl text-ink tabular-nums">{m.history.latest.valueText}</span>
                        <span className="text-sm text-ink-soft">{m.history.latest.unitAsReported}</span>
                        {m.history.change && m.history.change.direction !== "same" && (
                          <span className="text-xs text-ink-faint">
                            {m.history.change.direction === "up" ? "up" : "down"} from {m.history.change.from.valueText}
                          </span>
                        )}
                        <RangeBadge status={m.history.latest.rangeStatus} />
                      </span>
                    </summary>
                    <div className="mt-3 grid gap-3 rounded-2xl bg-canvas p-4 text-sm sm:grid-cols-[1fr_200px]">
                      <div className="space-y-1.5 text-ink-soft">
                        {ch && (
                          <p>
                            <span className="font-semibold text-ink">{CHANGE_LABEL[ch.kind]}{ch.stale ? " (older than a year)" : ""}. </span>
                            {ch.summary}
                          </p>
                        )}
                        {ch && <p className="text-xs text-ink-faint">How it&apos;s judged: {ch.basis}</p>}
                        <p className="text-xs text-ink-faint">
                          Latest {m.history.latest.observedOn ?? "undated"} · lab range {m.history.latest.refText ?? "not printed"} · {m.history.points.length} result{m.history.points.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      {plot.length >= 2 ? (
                        <Sparkline points={plot} unit={plot[0] ? (m.history.latest.unitAsReported ?? "") : ""} title={`${m.history.name} history`} />
                      ) : (
                        <p className="self-center text-xs text-ink-faint">One result so far: a trend needs at least two.</p>
                      )}
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="mt-6 rounded-[var(--radius-card)] border border-dashed border-sage/70 bg-mint-soft/40 p-5 text-ink-soft">
            Nothing measured for this system yet. It isn&apos;t assumed to be normal: results will appear once a report includes them.
          </p>
        )}

        <div className="mt-8 grid gap-8 sm:grid-cols-2">
          <div>
            <h3 className="mb-2 font-display text-lg">What stands out</h3>
            {s.observations.length ? (
              <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
                {s.observations.map((o) => (
                  <li key={o}>{o}</li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">{s.dataState === "none" ? "No measurements yet." : "Nothing outside your lab's ranges, and no changes to note."}</p>
            )}
          </div>
          <div>
            <h3 className="mb-2 font-display text-lg">Next steps</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              {s.nextSteps.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-display text-lg">Not measured</h3>
            <p className="text-sm text-ink-soft">{s.missing.length ? s.missing.map((m) => m.name).join(", ") : "Everything mapped to this system was measured."}</p>
          </div>
          <div className="sm:col-span-2">
            <h3 className="mb-1 font-display text-lg">How it connects to you</h3>
            <p className="mb-2 text-xs text-ink-faint">From your digital twin. Every link shows what it&apos;s based on; Clarity doesn&apos;t invent links.</p>
            <ConnectionList items={s.connections} empty="Nothing you've told Clarity links to this system yet." />
          </div>
          <div>
            <h3 className="mb-2 font-display text-lg">What this can&apos;t tell you</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              <li>Anything about the markers that weren&apos;t measured. Unmeasured isn&apos;t normal.</li>
              <li>
                {reports > 1
                  ? `Whether a change is lasting: it's based on ${reports} report dates.`
                  : "Whether anything has changed: there's only one report date so far."}
              </li>
              <li>A diagnosis. A professional reads these together with your history and an examination.</li>
            </ul>
          </div>
          <div>
            <h3 className="mb-2 font-display text-lg">Keep in mind</h3>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-soft">
              {s.limitations.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        </div>

        {s.refs.length > 0 && (
          <div className="mt-8 border-t border-line pt-5">
            <EvidenceList items={s.refs} title="Supporting evidence" />
          </div>
        )}
        {s.dataState !== "none" && (
          <Link
            href={`/app?q=${encodeURIComponent(`What do my results for ${s.system.name.toLowerCase()} mean?`)}`}
            className="mt-6 inline-block text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4"
          >
            Ask Clarity about these results
          </Link>
        )}
      </section>
    </div>
  );
}
