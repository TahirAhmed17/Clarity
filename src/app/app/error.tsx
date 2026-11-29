"use client";

import { Button } from "@/components/ui/primitives";

/** Fallback for any /app page that fails to load. Server error details are never shown. */
export default function AppError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <div className="mx-auto max-w-xl rounded-[1.5rem] bg-white p-6 ring-1 ring-line">
      <h1 className="font-display text-2xl text-ink">This page couldn&apos;t load</h1>
      <p className="mt-2 text-ink-soft">
        Try again in a moment. If Clarity is running on a server connected to a real database, health pages stay switched off until member sign-in is set up; run it in seed mode to use synthetic data.
      </p>
      <Button className="mt-4" onClick={() => retry()}>
        Try again
      </Button>
    </div>
  );
}
