"use client";

import { useState } from "react";
import { BodyMap } from "@/components/body/body-map";
import { EvidenceList } from "@/components/features/evidence-list";
import { Badge, Card, RangeBadge } from "@/components/ui/primitives";
import type { SystemId } from "@/data/evidence/catalogue";
import type { DigitalHealthTwin, NodeRef, RelationGround, Relationship } from "@/server/twin/digital-twin";
import type { ScenarioParameter, ScenarioView } from "@/server/twin/scenarios";

export type ScenarioSet = { id: string; title: string; parameter: ScenarioParameter; views: ScenarioView[] };

const GROUND: Record<RelationGround, { text: string; tone: "neutral" | "mist" | "lime" | "teal" }> = {
  definition: { text: "Biomarker definition", tone: "neutral" },
  record_link: { text: "Record link", tone: "neutral" },
  curated_evidence: { text: "Curated evidence", tone: "mist" },
  clarity_mapping: { text: "Clarity mapping", tone: "neutral" },
  your_data: { text: "Your data (association)", tone: "lime" },
};

const key = (n: NodeRef) => `${n.type}:${n.id}`;

function RelationList({ items, label, empty = "No links recorded." }: { items: Relationship[]; label: (n: NodeRef) => string; empty?: string }) {
  if (!items.length) return <p className="text-sm text-ink-soft">{empty}</p>;
  return (
    <ul className="space-y-2 text-sm">
      {items.map((r, i) => (
        <li key={i} className="rounded-xl bg-canvas px-3 py-2">
          <span className="font-medium text-ink">
            {label(r.from)} → {label(r.to)}
          </span>{" "}
          <Badge tone={GROUND[r.ground].tone}>{GROUND[r.ground].text}</Badge>
          <span className="mt-0.5 block text-xs text-ink-soft">{r.basis}</span>
        </li>
      ))}
    </ul>
  );
}

export function TwinExplorer({ twin, scenarios }: { twin: DigitalHealthTwin; scenarios: ScenarioSet[] }) {
  const initial = twin.organSystems.find((s) => s.outsideRange > 0) ?? twin.organSystems.find((s) => s.dataState !== "none") ?? twin.organSystems[0];
  const [selected, setSelected] = useState<SystemId>(initial.id);
  const [scenarioId, setScenarioId] = useState(scenarios[0]?.id ?? "");
  const system = twin.organSystems.find((s) => s.id === selected)!;
  const [values, setValues] = useState<Record<string, number>>({});
  const set = scenarios.find((s) => s.id === scenarioId);
  const scenario = set ? (set.views.find((v) => v.value === (values[set.id] ?? set.parameter.defaultValue)) ?? set.views[0]) : undefined;

  const label = (n: NodeRef): string => {
    if (n.type === "biomarker") return twin.clinicalSignals.find((c) => (c.code ?? c.name) === n.id)?.name ?? n.id;
    if (n.type === "system") return twin.organSystems.find((s) => s.id === n.id)?.name ?? n.id;
    if (n.type === "wearable") return twin.wearableSignals.find((w) => w.metric === n.id)?.label ?? n.id;
    if (n.type === "symptom") return `Symptom: ${twin.symptoms.find((s) => s.id === n.id)?.description ?? n.id}`;
    if (n.type === "goal") return `Goal: ${twin.goals.find((g) => g.id === n.id)?.text ?? n.id}`;
    if (n.type === "action") return `Plan step: ${twin.recommendations.find((a) => a.id === n.id)?.title ?? n.id}`;
    if (n.type === "theme") return `Theme: ${n.id}`;
    return n.id;
  };

  const signals = twin.clinicalSignals.filter((c) => c.systems.includes(selected));
  const signalKeys = new Set(signals.map((c) => `biomarker:${c.code ?? c.name}`));
  const systemLinks = twin.relationships.filter((r) => key(r.to) === `system:${selected}`);
  const themes = new Set(twin.relationships.filter((r) => signalKeys.has(key(r.from)) && r.to.type === "theme").map((r) => key(r.to)));
  const personLinks = twin.relationships.filter((r) => (signalKeys.has(key(r.from)) && r.to.type === "theme") || (themes.has(key(r.to)) && ["symptom", "goal", "action"].includes(r.from.type)));

  return (
    <div className="space-y-12">
      <div className="grid gap-8 lg:grid-cols-[minmax(280px,420px)_1fr] lg:items-start">
        <div className="mx-auto w-full max-w-[380px] lg:sticky lg:top-20 lg:max-w-none">
          <BodyMap
            systems={twin.organSystems.map((s) => ({ id: s.id, name: s.name, outsideRangeCount: s.outsideRange, dataState: s.dataState }))}
            selected={selected}
            onSelect={setSelected}
          />
        </div>
        <section aria-live="polite" aria-labelledby="twin-system" className="min-w-0 space-y-6">
          <div>
            <div className="flex flex-wrap gap-2">
              <Badge tone={system.dataState === "none" ? "neutral" : "mist"}>{system.dataState === "none" ? "Not measured" : system.dataState === "complete" ? "Core markers measured" : "Partly measured"}</Badge>
              {system.outsideRange > 0 && <Badge tone="coral">{system.outsideRange} outside your lab&apos;s range</Badge>}
            </div>
            <h2 id="twin-system" className="mt-2 font-display text-4xl tracking-tight text-ink">
              {system.name}
            </h2>
          </div>

          <Card>
            <h3 className="font-semibold text-ink">Linked measurements</h3>
            {signals.length ? (
              <ul className="hairline mt-1">
                {signals.map((c) => (
                  <li key={c.ref.biomarkerId} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span>
                      <span className="text-ink">{c.name}</span>
                      <span className="block text-xs text-ink-faint">
                        {c.observedOn ?? "undated"}
                        {c.freshnessDays !== null ? ` (${c.freshnessDays} days ago)` : ""} · {c.provenance === "corrected_by_you" ? "corrected by you" : c.provenance === "synthetic_seed" ? "synthetic demo data" : c.ref.documentName ?? c.provenance} · {c.pointCount} result{c.pointCount === 1 ? "" : "s"}
                        {c.stale ? " · older than a year" : ""}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-display text-lg tabular-nums text-ink">{c.valueText}</span>
                      <span className="text-ink-soft">{c.unit}</span>
                      <RangeBadge status={c.rangeStatus} />
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-ink-soft">Nothing measured for this system yet. That&apos;s unknown, not normal.</p>
            )}
            {system.missingCore.length > 0 && <p className="mt-3 text-sm text-ink-soft">Not measured yet: {system.missingCore.join(", ")}.</p>}
          </Card>

          <Card>
            <h3 className="font-semibold text-ink">How it connects to you</h3>
            <p className="mb-3 text-xs text-ink-faint">Every link shows what it&apos;s based on. Clarity doesn&apos;t invent links.</p>
            <RelationList items={personLinks} label={label} />
          </Card>

          <details className="text-sm">
            <summary className="cursor-pointer font-semibold text-teal-ink">Why these measurements belong to this system ({systemLinks.length})</summary>
            <div className="mt-2">
              <RelationList items={systemLinks} label={label} />
            </div>
          </details>
        </section>
      </div>

      <section aria-labelledby="whole-body">
        <h2 id="whole-body" className="font-display text-2xl text-ink">
          Whole-body signals
        </h2>
        <p className="mt-1 text-sm text-ink-soft">Wearable data isn&apos;t tied to one organ, so it&apos;s shown here.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {twin.wearableSignals.map((w) => (
            <Card key={w.metric}>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={w.provenance === "synthetic_seed" ? "coral" : "neutral"}>{w.provenance === "synthetic_seed" ? "Synthetic demo data" : "Your export"}</Badge>
                {w.stale && <Badge tone="neutral">Data too old</Badge>}
              </div>
              <p className="mt-2 text-sm text-ink-soft">{w.label}</p>
              <p className="font-display text-2xl text-ink">
                {w.avg7d?.toLocaleString("en-GB")} <span className="text-sm text-ink-soft">{w.unit}</span>
              </p>
              <p className="text-xs text-ink-faint">
                {w.days}-day average up to {w.latestDay}
              </p>
            </Card>
          ))}
          {twin.wearableSignals.length === 0 && <p className="text-sm text-ink-soft">No wearable data yet.</p>}
        </div>
        <div className="mt-4">
          <RelationList
            items={twin.relationships.filter((r) => r.kind === "observed_association")}
            label={label}
            empty="No clear pattern between these signals in your data (details on the Preventive page)."
          />
        </div>
      </section>

      <section aria-labelledby="scenarios">
        <h2 id="scenarios" className="font-display text-2xl text-ink">
          Explore a &ldquo;what if&rdquo;
        </h2>
        <p className="mt-1 max-w-3xl text-sm text-ink-soft">For learning, not prediction. Each one keeps your data, the assumption, published evidence and what Clarity can&apos;t predict apart.</p>
        <div className="mt-4 flex flex-wrap gap-2" role="group" aria-label="Choose a scenario">
          {scenarios.map((s) => (
            <button
              key={s.id}
              type="button"
              aria-pressed={s.id === scenarioId}
              onClick={() => setScenarioId(s.id)}
              className="rounded-full bg-white px-4 py-2 text-sm font-medium text-ink ring-1 ring-line aria-pressed:bg-ink aria-pressed:text-white"
            >
              {s.title}
            </button>
          ))}
        </div>
        {set && scenario && (
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label={`Assumption: ${set.parameter.label}`}>
            <span className="font-semibold text-ink">{set.parameter.label}:</span>
            {set.parameter.options.map((o) => (
              <button
                key={o}
                type="button"
                aria-pressed={scenario.value === o}
                onClick={() => setValues((v) => ({ ...v, [set.id]: o }))}
                className="rounded-full bg-white px-3 py-1 ring-1 ring-line aria-pressed:bg-lime/30 aria-pressed:ring-lime-ink"
              >
                {o} {set.parameter.unit}
              </button>
            ))}
          </div>
        )}
        {scenario && (
          <div className="mt-4 grid gap-4 md:grid-cols-2" data-testid="scenario">
            <Card>
              <Badge tone="neutral">Your data</Badge>
              <ul className="mt-2 space-y-1.5 text-sm">
                {scenario.observed.map((o) => (
                  <li key={o.label}>
                    <span className="font-medium text-ink">{o.label}:</span> <span className="text-ink-soft">{o.value}</span>
                    <span className="block text-xs text-ink-faint">
                      {o.source}
                      {o.stale ? " · data too old to describe the present" : ""}
                    </span>
                  </li>
                ))}
              </ul>
              {scenario.observedAssociations.map((a) => (
                <p key={a} className="mt-2 text-xs text-ink-soft">
                  {a}
                </p>
              ))}
              <details className="mt-3 text-xs">
                <summary className="cursor-pointer font-semibold text-teal-ink">Records used</summary>
                <ul className="mt-1 list-disc pl-5 text-ink-soft">
                  {scenario.dataUsed.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              </details>
            </Card>
            <Card>
              <Badge tone="lime">Assumption (hypothetical)</Badge>
              <p className="mt-2 text-sm text-ink">{scenario.assumption}</p>
              {scenario.size && (
                <p className="mt-2 text-sm text-ink-soft">
                  <span className="font-semibold text-ink">Size of the change: </span>
                  {scenario.size}
                </p>
              )}
              <p className="mt-3 text-xs font-semibold text-ink">What you could watch</p>
              <ul className="list-disc pl-5 text-xs text-ink-soft">
                {scenario.watch.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </Card>
            <Card>
              <Badge tone="mist">Published evidence (general, not about you)</Badge>
              <div className="mt-2">
                <EvidenceList items={scenario.evidence} title="Sources" />
              </div>
            </Card>
            <Card className="bg-stone/40">
              <Badge tone="coral">Not predicted</Badge>
              <p className="mt-2 text-sm text-ink">{scenario.notPredicted}</p>
              <p className="mt-3 text-xs font-semibold text-ink">Why it&apos;s uncertain</p>
              <ul className="list-disc pl-5 text-xs text-ink-soft">
                {scenario.uncertainty.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-ink-soft">
                <span className="font-semibold text-ink">Association, not cause: </span>
                {scenario.causation}
              </p>
            </Card>
          </div>
        )}
      </section>
    </div>
  );
}
