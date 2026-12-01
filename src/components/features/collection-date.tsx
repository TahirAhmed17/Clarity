"use client";

import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { Button } from "@/components/ui/primitives";

/**
 * The date a blood sample was collected. Clarity never guesses an ambiguous date (25/11 vs 11/25),
 * so when a report had none the user adds it here; every result from that report is then dated,
 * and can count towards the Clarity Score and trends.
 */
export function CollectionDate({ id, collectedOn }: { id: string; collectedOn: string | null }) {
  const router = useRouter();
  const inputId = useId();
  const [open, setOpen] = useState(!collectedOn);
  const [value, setValue] = useState(collectedOn ?? "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);

  if (!open && collectedOn) {
    return (
      <span className="mt-1 block text-sm text-ink-soft">
        Collected {collectedOn}{" "}
        <button type="button" onClick={() => setOpen(true)} className="underline decoration-line underline-offset-4 hover:text-ink">
          Change date
        </button>
      </span>
    );
  }

  return (
    <form
      className="mt-2 rounded-2xl bg-mist-soft/60 p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        const res = await fetch(`/api/documents/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ collectedOn: value }) }).catch(() => null);
        const j = await res?.json().catch(() => ({}));
        setBusy(false);
        if (!res?.ok) return setErr(j?.error?.message ?? "Couldn't save the date.");
        setOpen(false);
        router.refresh();
      }}
    >
      <label htmlFor={inputId} className="block text-sm font-medium text-ink">
        {collectedOn ? "Collection date" : "When was this sample collected?"}
      </label>
      {!collectedOn && (
        <p className="mt-0.5 text-xs text-ink-soft">The date on this report couldn&apos;t be read safely. Until it&apos;s added, these results can&apos;t count towards your Clarity Score or trends.</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          id={inputId}
          type="date"
          required
          max={today}
          min="1900-01-01"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink"
        />
        <Button type="submit" disabled={busy || !value} className="h-9">
          {busy ? "Saving…" : "Save date"}
        </Button>
        {collectedOn && (
          <Button type="button" variant="secondary" className="h-9" onClick={() => (setOpen(false), setValue(collectedOn), setErr(null))}>
            Cancel
          </Button>
        )}
      </div>
      {err && (
        <p role="alert" className="mt-2 text-sm text-coral-ink">
          {err}
        </p>
      )}
    </form>
  );
}
