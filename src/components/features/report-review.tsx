"use client";

import { useState } from "react";
import { Button, Card, RangeBadge } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { ReportReview } from "@/server/ingestion/pending-report";

/** What was read from a photo or scan, for the person to check against the paper. Nothing is saved until they confirm. */
export function ReportReviewCard<T>({ review, filename, onSaved, onDiscarded }: { review: ReportReview; filename: string; onSaved: (result: T) => void; onDiscarded: () => void }) {
  const [keep, setKeep] = useState(() => new Set(review.rows.map((r) => r.index)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function finish(action: "save" | "discard") {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/ingest/report/confirm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: review.id, action, keep: [...keep] }) });
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error(body?.error?.message ?? "Couldn't save that. Please try again.");
      if (action === "save") onSaved(body as T);
      else onDiscarded();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't save that. Please try again.");
      setBusy(false);
    }
  }

  return (
    <Card aria-label="Check what was read from your photo">
      <h3 className="font-display text-2xl text-ink">Check these against your report</h3>
      <p className="mt-1 max-w-2xl text-sm text-ink-soft">
        Google Gemini copied {review.rows.length} results from <span className="break-all">{filename}</span>. Untick anything that doesn&apos;t match the paper. Nothing is saved yet.
      </p>
      <p className="mt-3 text-sm text-ink">Collected: {review.collectedOn ?? "no clear date found"}</p>
      {review.unclear.length > 0 && <p className="mt-3 rounded-2xl bg-coral-soft px-4 py-3 text-sm text-coral-ink">Too unclear to read, so left out: {review.unclear.join(", ")}.</p>}
      <ul className="hairline mt-3 max-h-[26rem] overflow-y-auto text-sm">
        {review.rows.map((r) => (
          <li key={r.index}>
            <label className={cn("grid cursor-pointer grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-0.5 py-2.5 sm:grid-cols-[auto_1.4fr_1fr_1fr_auto]", !keep.has(r.index) && "opacity-50")}>
              <input
                type="checkbox"
                checked={keep.has(r.index)}
                onChange={() => setKeep((k) => { const n = new Set(k); if (!n.delete(r.index)) n.add(r.index); return n; })}
                className="size-4 accent-teal-ink"
              />
              <span className="text-ink">{r.name}</span>
              <span className="font-semibold tabular-nums text-ink">
                {r.value} <span className="font-normal text-ink-soft">{r.unit}</span>
              </span>
              <span className="col-start-2 text-ink-soft sm:col-start-auto">{r.range ? `Range ${r.range}` : "No range printed"}</span>
              <span className="justify-self-end">
                <RangeBadge status={r.status} />
              </span>
            </label>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-3 rounded-2xl bg-coral-soft px-4 py-3 text-sm text-coral-ink">{error}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button type="button" disabled={busy || keep.size === 0} onClick={() => void finish("save")}>
          Save {keep.size} {keep.size === 1 ? "result" : "results"}
        </Button>
        <Button type="button" variant="secondary" disabled={busy} onClick={() => void finish("discard")}>
          Discard photo
        </Button>
      </div>
    </Card>
  );
}
