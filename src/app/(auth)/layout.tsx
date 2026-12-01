import Link from "next/link";
import type { ReactNode } from "react";
import { BRAND, HEALTH_DISCLAIMER } from "@/lib/constants";

/** Calm, single-column frame for sign-in, sign-up, password recovery and onboarding. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="tide relative flex min-h-dvh flex-col">
      <header className="px-6 pt-6 sm:px-10">
        <Link href="/" className="font-display text-2xl tracking-tight text-ink">
          {BRAND.name}
        </Link>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">{children}</main>
      <footer className="px-6 pb-6 text-center text-xs text-ink-faint sm:px-10">{HEALTH_DISCLAIMER}</footer>
    </div>
  );
}
