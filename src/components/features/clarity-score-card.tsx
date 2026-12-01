import Link from "next/link";
import { Sparkline } from "@/components/charts/sparkline";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { ClarityScoreResult, ScoreDomain, ScoreTrend } from "@/server/score/clarity-score";

const STATUS_TEXT: Record<ScoreDomain["status"], string> = {
  scored: "",
  insufficient_data: "Not enough data",
  stale: "Data too old",
  not_scored: "Shown, not scored",
};

function Ring({ score }: { score: number | null }) {
  const r = 54;
  const c = 2 * Math.PI * r;
  const filled = score === null ? 0 : (score / 100) * c;
  return (
    <svg viewBox="0 0 140 140" className="size-36 shrink-0 sm:size-40" role="img" aria-label={score === null ? "Clarity Score: not enough data" : `Clarity Score ${score} out of 100`}>
      <defs>
        <linearGradient id="score-ring" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="var(--color-lime)" />
          <stop offset="55%" stopColor="var(--color-teal)" />
          <stop offset="100%" stopColor="var(--color-cobalt)" />
        </linearGradient>
      </defs>
      <circle cx="70" cy="70" r={r} fill="none" stroke="var(--color-chart-grid)" strokeWidth="12" strokeDasharray={score === null ? "4 6" : undefined} />
      {score !== null && (
        <circle cx="70" cy="70" r={r} fill="none" stroke="url(#score-ring)" strokeWidth="12" strokeLinecap="round" strokeDasharray={`${filled} ${c}`} transform="rotate(-90 70 70)" />
      )}
      <text x="70" y={score === null ? 76 : 74} textAnchor="middle" className="fill-ink font-display" fontSize={score === null ? 26 : 40}>
        {score === null ? "—" : score}
      </text>
      {score !== null && (
        <text x="70" y="96" textAnchor="middle" className="fill-ink-faint" fontSize="12">
          out of 100
        </text>
      )}
    </svg>
  );
}

function DomainRow({ d }: { d: ScoreDomain }) {
  return (
    <li className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm">
      <span className="text-ink">{d.name}</span>
      {d.status === "scored" ? <span className="font-semibold tabular-nums text-ink">{d.score}</span> : <Badge tone="neutral">{STATUS_TEXT[d.status]}</Badge>}
      <span className="col-span-2 h-1.5 overflow-hidden rounded-full bg-chart-grid" aria-hidden="true">
        {d.status === "scored" && <span className="block h-full rounded-full bg-chart-mark" style={{ width: `${d.score}%` }} />}
      </span>
    </li>
  );
}

export function ClarityScoreCard({ result, trend, activeDays, showFlags = true }: { result: ClarityScoreResult; trend: ScoreTrend; activeDays: number; showFlags?: boolean }) {
  const { coverage } = result;
  const scored = result.domains.filter((d) => d.status === "scored");
  const weightSum = scored.reduce((n, d) => n + d.weight, 0);
  const trendPoints = trend.points.filter((p): p is { date: string; score: number } => p.score !== null).map((p) => ({ date: p.date, value: p.score, label: String(p.score) }));
  const flat = trendPoints.length >= 2 && trendPoints.every((p) => p.value === trendPoints[0].value);

  return (
    <div className={cn("grid items-start gap-4", showFlags && "xl:grid-cols-[1.15fr_1fr]")} data-testid="clarity-score">
      <section className="rounded-[1.5rem] bg-white p-5 shadow-[var(--shadow-soft)] ring-1 ring-line sm:p-6" aria-labelledby="score-title">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="score-title" className="font-display text-2xl tracking-tight text-ink">
            Clarity Score
          </h2>
          <Badge tone="coral">Experimental</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-soft">{result.experimentalLabel}</p>

        <div className="mt-5 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
          <Ring score={result.score} />
          <div className="w-full min-w-0 flex-1">
            {result.status === "insufficient_data" ? (
              result.coverage.excludedInputs.some((m) => m.includes("without a collection date")) ? (
                <p className="text-sm text-ink-soft">
                  Not enough information for a score yet. Your report&apos;s results don&apos;t have a collection date, so Clarity can&apos;t tell how recent they are.{" "}
                  <a href="/app/profile" className="font-semibold text-teal-ink underline underline-offset-4">
                    Add the date in Profile
                  </a>{" "}
                  and they&apos;ll be counted. Nothing missing is counted as normal.
                </p>
              ) : (
                <p className="text-sm text-ink-soft">
                  Not enough information for a score yet. Add a blood report so at least one group of lab results can be calculated. Nothing missing is counted as normal.
                </p>
              )
            ) : (
              <ul className="space-y-3" aria-label="Score by area">
                {result.domains.filter((d) => d.weight > 0 || d.inputs.length > 0).map((d) => (
                  <DomainRow key={d.id} d={d} />
                ))}
              </ul>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-3">
          <div>
            <dt className="text-ink-faint">Data coverage</dt>
            <dd className="font-semibold text-ink">
              {coverage.availableDomains} of {coverage.totalDomains} areas · {Math.round(coverage.weightCovered * 100)}%
            </dd>
          </div>
          <div>
            <dt className="text-ink-faint">Confidence</dt>
            <dd className="font-semibold capitalize text-ink">{coverage.confidence}</dd>
          </div>
          <div>
            <dt className="text-ink-faint">Calculated</dt>
            <dd className="font-semibold text-ink">{result.calculatedAt}</dd>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-ink-faint">Last 7 days</dt>
            <dd>
              {trend.status === "available" ? (
                <>
                  <Sparkline points={trendPoints} unit="" title="Clarity Score, last 7 days" />
                  <p className="text-xs text-ink-faint">
                    {flat ? "No change: no new data was dated in these 7 days. " : ""}
                    {trend.note}
                  </p>
                </>
              ) : (
                <p className="text-sm text-ink-soft">{trend.note}</p>
              )}
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-3">
            <dt className="text-ink-faint">Active days this week</dt>
            <dd className="text-sm text-ink">
              <span className="font-semibold">{activeDays} of 7</span> days with a plan step marked done. Rest days never count against you.
            </dd>
          </div>
        </dl>

        <details className="group mt-4 rounded-2xl bg-canvas px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-teal-ink">Why this score?</summary>
          <div className="mt-3 space-y-4 text-ink-soft">
            {result.status === "available" ? (
              <p>
                The score is the weighted average of the {scored.length} areas that had enough recent data:{" "}
                {scored.map((d, i) => (
                  <span key={d.id}>
                    {i ? " + " : ""}
                    {d.name.toLowerCase()} {d.score} × {d.weight}
                  </span>
                ))}
                , divided by {weightSum} = <strong className="text-ink">{result.score}</strong>. Areas without enough data are left out rather than counted as zero or as perfect, so the weights are rescaled to the areas used.
              </p>
            ) : (
              <p>No score: at least one group of lab results and half of the scoring weight are needed.</p>
            )}
            <ul className="space-y-3">
              {result.domains.map((d) => (
                <li key={d.id}>
                  <p className="font-semibold text-ink">
                    {d.name} {d.status === "scored" ? `· ${d.score}` : `· ${STATUS_TEXT[d.status]}`}
                    {d.weight > 0 ? <span className="font-normal text-ink-faint"> (weight {d.weight})</span> : null}
                  </p>
                  <p>{d.rule}</p>
                  <p className="text-ink">{d.reason}</p>
                  {d.inputs.length > 0 && (
                    <ul className="mt-1 list-disc pl-5">
                      {d.inputs.map((x) => (
                        <li key={x.label + x.value}>
                          {x.label}: {x.value}
                          {x.detail ? <span className="text-ink-faint"> — {x.detail}</span> : null}
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              ))}
            </ul>
            {(coverage.missingInputs.length > 0 || coverage.excludedInputs.length > 0) && (
              <div>
                <p className="font-semibold text-ink">Missing or left out</p>
                <ul className="list-disc pl-5">
                  {[...coverage.missingInputs, ...coverage.excludedInputs].map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            <p>
              <span className="font-semibold text-ink">Why it&apos;s experimental:</span> the areas, weights and point rules were chosen by Clarity and haven&apos;t been clinically reviewed or validated. Within your lab&apos;s range doesn&apos;t mean optimal, and the score is not a diagnosis. Methodology {result.methodologyVersion}, snapshot {result.sourceSnapshotId}.
            </p>
          </div>
        </details>
      </section>

      {showFlags && (
      <section
        className={cn("rounded-[1.5rem] p-5 ring-1 sm:p-6", result.flagged.length ? "bg-coral-soft/60 ring-coral/40" : "bg-white ring-line")}
        aria-labelledby="flags-title"
      >
        <h2 id="flags-title" className="font-display text-2xl tracking-tight text-ink">
          {result.flagged.length ? "Worth checking" : "Nothing outside your lab's ranges"}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          {result.flagged.length
            ? `${result.flagged.length} result${result.flagged.length === 1 ? " is" : "s are"} outside the range your lab printed, whatever the score says. Worth going through with a professional.`
            : "Your latest results are within the ranges your lab printed. Results that weren't measured aren't counted as normal."}
        </p>
        {result.flagged.length > 0 && (
          <ul className="mt-4 space-y-3">
            {result.flagged.map((f) => (
              <li key={f.name} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-coral/30">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="font-semibold text-ink">{f.name}</span>
                  <span className="text-sm font-semibold text-coral-ink">{f.status === "above" ? "▲ Above range" : "▼ Below range"}</span>
                </div>
                <p className="text-sm text-ink">
                  <span className="font-display text-xl">{f.valueText}</span> {f.unit}
                  <span className="text-ink-soft"> · lab range {f.refText ?? "not printed"}</span>
                </p>
                <p className="text-xs text-ink-faint">
                  {f.previous ? `Previously ${f.previous.valueText} on ${f.previous.observedOn}. ` : "No earlier result to compare. "}
                  {f.observedOn} · {f.source}
                </p>
              </li>
            ))}
          </ul>
        )}
        <Link href="/app/insights" className="mt-4 inline-block text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4">
          See every result in Results
        </Link>
      </section>
      )}
    </div>
  );
}
