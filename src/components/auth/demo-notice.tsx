import Link from "next/link";

/** Shown on the auth pages when the server runs the offline demo (no accounts). */
export function DemoNotice() {
  return (
    <div className="w-full max-w-md rounded-[1.75rem] bg-white/95 p-8 text-center ring-1 ring-line">
      <h1 className="font-display text-3xl text-ink">This is the demo</h1>
      <p className="mt-2 text-sm text-ink-soft">Accounts aren&apos;t switched on here. The demo uses a synthetic profile, so there&apos;s nothing to sign in to.</p>
      <Link href="/app" className="mt-6 inline-flex h-11 items-center rounded-full bg-ink px-6 text-sm font-semibold text-white">
        Open the demo
      </Link>
    </div>
  );
}
