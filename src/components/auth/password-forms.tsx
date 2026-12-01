"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Button } from "@/components/ui/primitives";

const field = "mt-1 w-full rounded-xl bg-white px-4 py-3 text-ink ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink";
const card = "w-full max-w-md rounded-[1.75rem] bg-white/95 p-7 shadow-[var(--shadow-soft)] ring-1 ring-line sm:p-9";

function Message({ tone, text }: { tone: "error" | "success"; text: string }) {
  return (
    <p role={tone === "error" ? "alert" : "status"} className={`mt-5 rounded-2xl px-4 py-3 text-sm ${tone === "error" ? "bg-coral-soft text-coral-ink" : "bg-mint-soft text-teal-ink"}`}>
      {text}
    </p>
  );
}

export function ForgotPasswordForm() {
  const id = useId();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/auth/forgot-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    setMsg(r?.ok ? { tone: "success", text: j.message } : { tone: "error", text: j?.error?.message ?? "Couldn't send the link. Please try again." });
  }

  return (
    <div className={card}>
      <h1 className="font-display text-3xl tracking-tight text-ink">Reset your password</h1>
      <p className="mt-2 text-sm text-ink-soft">Enter your email and we&apos;ll send you a link to choose a new password.</p>
      {msg && <Message {...msg} />}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium text-ink" htmlFor={`${id}-email`}>
          Email
          <input id={`${id}-email`} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className={field} />
        </label>
        <Button type="submit" disabled={busy || !email} className="h-12 w-full">
          {busy ? "Sending…" : "Send reset link"}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm text-ink-soft">
        <Link href="/sign-in" className="font-semibold text-teal-ink underline underline-offset-4">
          Back to sign in
        </Link>
      </p>
    </div>
  );
}

export function ResetPasswordForm() {
  const id = useId();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const mismatch = confirm.length > 0 && confirm !== password;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (mismatch) return;
    setBusy(true);
    setMsg(null);
    const r = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    setBusy(false);
    if (r?.ok) {
      setMsg({ tone: "success", text: "Password updated. Taking you to Clarity…" });
      window.location.assign(j.redirectTo ?? "/app");
    } else setMsg({ tone: "error", text: j?.error?.message ?? "Couldn't update the password. Please try again." });
  }

  return (
    <div className={card}>
      <h1 className="font-display text-3xl tracking-tight text-ink">Choose a new password</h1>
      {msg && <Message {...msg} />}
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium text-ink" htmlFor={`${id}-pw`}>
          New password
          <input id={`${id}-pw`} type={show ? "text" : "password"} autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className={field} />
        </label>
        <label className="block text-sm font-medium text-ink" htmlFor={`${id}-confirm`}>
          Confirm new password
          <input
            id={`${id}-confirm`}
            type={show ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={mismatch}
            aria-describedby={`${id}-hint`}
            className={field}
          />
        </label>
        <p id={`${id}-hint`} className={`text-xs ${mismatch ? "text-coral-ink" : "text-ink-faint"}`}>
          {mismatch ? "The passwords don't match." : "At least 8 characters."}
        </p>
        <label className="flex items-center gap-2 text-sm text-ink-soft">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-[var(--color-chart-mark)]" />
          Show passwords
        </label>
        <Button type="submit" disabled={busy || password.length < 8 || mismatch || !confirm} className="h-12 w-full">
          {busy ? "Saving…" : "Save new password"}
        </Button>
      </form>
    </div>
  );
}
