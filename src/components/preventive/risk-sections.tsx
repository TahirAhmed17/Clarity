import { Badge, Card, RangeBadge } from "@/components/ui/primitives";
import { ORGAN_AGE_STATUS } from "@/server/risk/organ-age";
import type { MethodStatus, RiskAssessmentReport } from "@/server/risk/registry";

/** Validated risk tools and the risk factors Clarity can see (M7.1), shown on the Preventive page. */

const METHOD_BADGE: Record<MethodStatus, string> = {
  verified_and_licensed: "Verified and licensed",
  equations_not_verified: "Equations not verified",
  licence_does_not_permit: "Licence doesn't permit use",
};

export function RiskTools({ risk }: { risk: RiskAssessmentReport }) {
  return (
    <>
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
                <summary className="cursor-pointer font-semibold text-teal-ink">
                  Inputs ({t.inputs.filter((i) => i.status === "available").length} of {t.inputs.length} available)
                </summary>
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
    </>
  );
}

export function RiskFactors({ risk }: { risk: RiskAssessmentReport }) {
  return (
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
  );
}

export function OrganAgeCard() {
  return (
    <Card data-testid="organ-age">
      <div className="flex flex-wrap gap-1.5">
        <Badge tone="coral">Research</Badge>
        <Badge tone="neutral">Organ age not available</Badge>
      </div>
      <p className="mt-3 font-display text-2xl text-ink">No organ ages</p>
      <p className="mt-2 text-sm text-ink-soft">{ORGAN_AGE_STATUS.reason}</p>
      <p className="mt-2 text-xs text-ink-faint">
        Candidate reviewed: {ORGAN_AGE_STATUS.candidate.citation} Requires: {ORGAN_AGE_STATUS.candidate.requires}.
      </p>
    </Card>
  );
}
