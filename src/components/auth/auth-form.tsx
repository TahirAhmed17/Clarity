"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/primitives";

/**
 * Email + password form for sign-in and sign-up. Talks only to Clarity's own /api/auth routes;
 * the session is set by the server as HTTP-only cookies, so nothing auth-related lives in the page.
 */

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="size-4">
      <path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" />
      <path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.4 14c-.2-.6-.3-1.3-.3-2s.1-1.4.3-2V7.4H3.1a10 10 0 0 0 0 9.2z" />
      <path fill="#EA4335" d="M12 5.9c1.5 0 2.8.5 3.8 1.5l2.9-2.9A10 10 0 0 0 3.1 7.4L6.4 10c.8-2.4 3-4.1 5.6-4.1z" />
    </svg>
  );
}

export function AuthForm({ mode, next, googleEnabled, notice }: { mode: "sign-in" | "sign-up"; next: string; googleEnabled: boolean; notice?: { tone: "info" | "error"; text: string } }) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "error" | "success"; text: string } | null>(notice ?? null);
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const r = await fetch(mode === "sign-in" ? "/api/auth/sign-in" : "/api/auth/sign-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, next }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return setMessage({ tone: "error", text: j?.error?.message ?? "Something went wrong. Please try again." });
      if (j.status === "check_email") {
        setSent(true);
        return setMessage({ tone: "success", text: j.message });
      }
      window.location.assign(j.redirectTo ?? "/app");
    } catch {
      setMessage({ tone: "error", text: "Couldn't reach Clarity. Check your connection and try again." });
    } finally {
      setBusy(false);
    }
  }

  const title = mode === "sign-in" ? "Welcome back" : "Create your account";
  const field = "mt-1 w-full rounded-xl bg-white px-4 py-3 text-ink ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink";

  return (
    <div className="w-full max-w-md rounded-[1.75rem] bg-white/95 p-7 shadow-[var(--shadow-soft)] ring-1 ring-line sm:p-9">
      <h1 className="font-display text-3xl tracking-tight text-ink sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm text-ink-soft">
        {mode === "sign-in" ? "Sign in to see your results, changes and next move." : "Bring your lab reports and health data together in one calm place."}
      </p>

      {message && (
        <p role={message.tone === "error" ? "alert" : "status"} className={`mt-5 rounded-2xl px-4 py-3 text-sm ${message.tone === "error" ? "bg-coral-soft text-coral-ink" : message.tone === "success" ? "bg-mint-soft text-teal-ink" : "bg-mist-soft text-ink-soft"}`}>
          {message.text}
        </p>
      )}

      {sent ? (
        <p className="mt-6 text-sm text-ink-soft">
          Didn&apos;t get it? Check your spam folder, or{" "}
          <button type="button" className="font-semibold text-teal-ink underline underline-offset-4" onClick={() => (setSent(false), setMessage(null))}>
            try again
          </button>
          .
        </p>
      ) : (
        <>
          {googleEnabled && (
            <>
              <a
                href={`/api/auth/google?next=${encodeURIComponent(next)}`}
                className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-full bg-white text-sm font-semibold text-ink ring-1 ring-line transition-colors hover:ring-teal-ink/40 focus-visible:outline-2 focus-visible:outline-teal-ink"
              >
                <GoogleMark />
                Continue with Google
              </a>
              <div className="my-6 flex items-center gap-3 text-xs text-ink-faint" aria-hidden>
                <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
              </div>
            </>
          )}
          <form onSubmit={submit} className={googleEnabled ? "space-y-4" : "mt-6 space-y-4"} noValidate={false}>
            <label className="block text-sm font-medium text-ink" htmlFor={`${id}-email`}>
              Email
              <input id={`${id}-email`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
            </label>
            <div>
              <div className="flex items-baseline justify-between">
                <label className="text-sm font-medium text-ink" htmlFor={`${id}-password`}>
                  Password
                </label>
                {mode === "sign-in" && (
                  <Link href="/forgot-password" className="text-xs font-semibold text-teal-ink underline-offset-4 hover:underline">
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="relative">
                <input
                  id={`${id}-password`}
                  type={show ? "text" : "password"}
                  autoComplete={mode === "sign-in" ? "current-password" : "new-password"}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-describedby={mode === "sign-up" ? `${id}-pw-hint` : undefined}
                  className={`${field} pr-20`}
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  aria-pressed={show}
                  className="absolute top-1/2 right-2 mt-0.5 -translate-y-1/2 rounded-full px-3 py-1.5 text-xs font-semibold text-teal-ink hover:bg-mint-soft focus-visible:outline-2 focus-visible:outline-teal-ink"
                >
                  {show ? "Hide" : "Show"}
                </button>
              </div>
              {mode === "sign-up" && (
                <p id={`${id}-pw-hint`} className="mt-1 text-xs text-ink-faint">
                  At least 8 characters.
                </p>
              )}
            </div>
            <Button type="submit" disabled={busy || !email || password.length < (mode === "sign-up" ? 8 : 1)} className="h-12 w-full">
              {busy ? (mode === "sign-in" ? "Signing in…" : "Creating your account…") : mode === "sign-in" ? "Sign in" : "Create account"}
            </Button>
          </form>
        </>
      )}

      <p className="mt-6 text-center text-sm text-ink-soft">
        {mode === "sign-in" ? (
          <>
            New to Clarity?{" "}
            <Link href={`/sign-up${next !== "/app" ? `?next=${encodeURIComponent(next)}` : ""}`} className="font-semibold text-teal-ink underline underline-offset-4">
              Create an account
            </Link>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <Link href="/sign-in" className="font-semibold text-teal-ink underline underline-offset-4">
              Sign in
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
