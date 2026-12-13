"use client";

import { useState } from "react";
import { Button } from "@/components/ui/primitives";

/** Makes a one-time QR code that links one phone to the demo on this screen. */
export function TelegramLink() {
  const [link, setLink] = useState<{ url: string; qr: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function create() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/telegram/link", { method: "POST" });
      const body = await r.json().catch(() => null);
      if (!r.ok) throw new Error(body?.error?.message ?? "Couldn't make a link. Please try again.");
      setLink(body);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Couldn't make a link. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4">
      {link && (
        <>
          {/* The SVG comes from our own server's QR library, with only the bot link in it. */}
          <div className="size-44 rounded-2xl bg-white p-3 ring-1 ring-line [&_svg]:size-full" role="img" aria-label="One-time QR code to link a phone to this screen" dangerouslySetInnerHTML={{ __html: link.qr }} />
          <p className="mt-2 text-sm text-ink-soft">
            Works once, for ten minutes.{" "}
            <a href={link.url} target="_blank" rel="noreferrer" className="font-semibold text-teal-ink underline underline-offset-4">
              Open it on this device
            </a>
          </p>
        </>
      )}
      <Button type="button" variant={link ? "secondary" : "primary"} disabled={busy} onClick={() => void create()} className={link ? "mt-3" : undefined}>
        {busy ? "Making a code…" : link ? "Make a new code" : "Link my phone"}
      </Button>
      {error && <p role="alert" className="mt-3 text-sm text-coral-ink">{error}</p>}
    </div>
  );
}
