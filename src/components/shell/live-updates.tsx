"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type Live = { version: number; text: string; href: string };

/** Checks for changes from a linked phone, refreshes the page's data and says what happened. */
export function LiveUpdates({ initialVersion }: { initialVersion: number }) {
  const router = useRouter();
  const version = useRef(initialVersion);
  const [note, setNote] = useState<Live | null>(null);

  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible") return;
      const live = (await fetch("/api/telegram/live", { method: "POST" }).then((r) => (r.ok ? r.json() : null)).catch(() => null)) as Live | null;
      if (stopped || !live || live.version === version.current) return;
      const newer = live.version > version.current; // lower means the server restarted
      version.current = live.version;
      if (!newer) return;
      setNote(live);
      router.refresh();
    };
    const timer = setInterval(() => void check(), 3000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [router]);

  return (
    <div role="status" aria-live="polite" data-print-hide className="pointer-events-none fixed inset-x-0 top-16 z-40 flex justify-center px-4">
      {note && (
        <div className="pointer-events-auto flex items-center gap-4 rounded-full bg-ink py-2 pr-2 pl-5 text-sm text-white shadow-[var(--shadow-soft)]">
          <span>{note.text}</span>
          {/* A full load, so Home also picks up the conversation from the phone. */}
          <a href={note.href} className="rounded-full bg-white px-4 py-1.5 font-semibold text-ink">
            Show
          </a>
          <button type="button" onClick={() => setNote(null)} aria-label="Dismiss" className="grid size-8 place-items-center rounded-full hover:bg-white/15">
            <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
}
