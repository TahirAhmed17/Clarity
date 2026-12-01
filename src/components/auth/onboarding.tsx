"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/primitives";

/**
 * First-time onboarding (Phase 1). Six short steps; every question is optional and the whole flow can
 * be skipped. Completion is saved on the server (profiles.preferences.onboarding), not in the browser.
 */

const GOALS = ["Feel more energetic", "Sleep more consistently", "Understand my cholesterol", "Be more active", "Keep track of my results over time"];
const STEPS = ["Welcome", "About you", "Your goals", "Your data", "Privacy", "Ready"] as const;
const THIS_YEAR = new Date().getFullYear();

type Sex = "" | "female" | "male" | "intersex";

export function Onboarding({ initialName }: { initialName: string }) {
  const id = useId();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(initialName);
  const [birthYear, setBirthYear] = useState("");
  const [sex, setSex] = useState<Sex>("");
  const [goals, setGoals] = useState<string[]>([]);
  const [customGoal, setCustomGoal] = useState("");
  const [sleep, setSleep] = useState("");
  const [movement, setMovement] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  // Move focus to each new step's heading so keyboard and screen-reader users know where they are.
  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  const yearNum = birthYear ? Number(birthYear) : null;
  const yearInvalid = yearNum !== null && (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > THIS_YEAR - 13);

  async function send(body: unknown) {
    setBusy(true);
    setError(null);
    const r = await fetch("/api/onboarding", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    const j = await r?.json().catch(() => ({}));
    if (r?.ok) return window.location.assign(j.redirectTo ?? "/app");
    setBusy(false);
    setError(j?.error?.message ?? "Couldn't save. Please try again.");
  }

  const complete = () =>
    send({
      action: "complete",
      profile: {
        displayName: name.trim() || undefined,
        birthYear: yearNum && !yearInvalid ? yearNum : null,
        sexAtBirth: sex || null,
        goals: [...goals, ...(customGoal.trim() ? [customGoal.trim()] : [])].slice(0, 5),
        routine: { ...(sleep.trim() ? { sleep: sleep.trim() } : {}), ...(movement.trim() ? { movement: movement.trim() } : {}) },
      },
    });
  const skip = () => send({ action: "skip" });

  const field = "mt-1 w-full rounded-xl bg-white px-4 py-3 text-ink ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink";
  const h = "font-display text-3xl tracking-tight text-ink outline-none sm:text-4xl";

  return (
    <div className="w-full max-w-xl rounded-[1.75rem] bg-white/95 p-7 shadow-[var(--shadow-soft)] ring-1 ring-line sm:p-10" data-testid="onboarding">
      <div className="mb-8 flex items-center justify-between gap-4">
        <p className="text-sm text-ink-faint" aria-live="polite">
          Step {step + 1} of {STEPS.length} · {STEPS[step]}
        </p>
        {step < STEPS.length - 1 && (
          <button type="button" onClick={skip} disabled={busy} className="text-sm font-semibold text-ink-soft underline-offset-4 hover:text-ink hover:underline">
            Skip setup
          </button>
        )}
      </div>
      <div className="mb-8 h-1 overflow-hidden rounded-full bg-mist-soft" aria-hidden>
        <div className="h-full rounded-full bg-chart-mark transition-[width] duration-500" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
      </div>

      {step === 0 && (
        <section>
          <h1 className={h}>Your health, understood.</h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-soft">
            Clarity brings your lab reports, wearable data and the context only you know together, so you can see what&apos;s changed and what a sensible next step might be.
          </p>
          <p className="mt-3 text-ink-soft">It takes about a minute to set up. Every question is optional.</p>
        </section>
      )}

      {step === 1 && (
        <section className="space-y-5">
          <h2 ref={heading} tabIndex={-1} className={h}>
            About you
          </h2>
          <label className="block text-sm font-medium text-ink" htmlFor={`${id}-name`}>
            What should Clarity call you?
            <input id={`${id}-name`} value={name} maxLength={80} autoComplete="given-name" onChange={(e) => setName(e.target.value)} className={field} />
          </label>
          <div>
            <label className="block text-sm font-medium text-ink" htmlFor={`${id}-year`}>
              Year of birth <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <input
              id={`${id}-year`}
              inputMode="numeric"
              placeholder="e.g. 1990"
              value={birthYear}
              onChange={(e) => setBirthYear(e.target.value.replace(/\D/g, "").slice(0, 4))}
              aria-invalid={yearInvalid}
              aria-describedby={`${id}-year-why`}
              className={`${field} max-w-40`}
            />
            <p id={`${id}-year-why`} className={`mt-1 text-xs ${yearInvalid ? "text-coral-ink" : "text-ink-faint"}`}>
              {yearInvalid ? "Enter a four-digit year." : "Only used to check whether age-based tools apply to you. Your results are always compared with your lab's own ranges."}
            </p>
          </div>
          <div>
            <label className="block text-sm font-medium text-ink" htmlFor={`${id}-sex`}>
              Sex recorded at birth <span className="font-normal text-ink-faint">(optional)</span>
            </label>
            <select id={`${id}-sex`} value={sex} onChange={(e) => setSex(e.target.value as Sex)} aria-describedby={`${id}-sex-why`} className={`${field} max-w-60`}>
              <option value="">Prefer not to say</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="intersex">Intersex</option>
            </select>
            <p id={`${id}-sex-why`} className="mt-1 text-xs text-ink-faint">
              Only used to show which inputs a heart-health risk tool would need. Leave it blank if you prefer.
            </p>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-5">
          <h2 ref={heading} tabIndex={-1} className={h}>
            What would you like help with?
          </h2>
          <fieldset>
            <legend className="text-sm text-ink-soft">Choose any that fit. You can change them later in Profile.</legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {GOALS.map((g) => {
                const on = goals.includes(g);
                return (
                  <button
                    key={g}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setGoals((cur) => (on ? cur.filter((x) => x !== g) : [...cur, g]))}
                    className="rounded-full bg-white px-4 py-2 text-sm text-ink ring-1 ring-line transition-colors aria-pressed:bg-mint-soft aria-pressed:text-teal-ink aria-pressed:ring-teal focus-visible:outline-2 focus-visible:outline-teal-ink"
                  >
                    {g}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="block text-sm font-medium text-ink" htmlFor={`${id}-goal`}>
            Something else <span className="font-normal text-ink-faint">(optional)</span>
            <input id={`${id}-goal`} value={customGoal} maxLength={120} onChange={(e) => setCustomGoal(e.target.value)} className={field} />
          </label>
          <label className="block text-sm font-medium text-ink" htmlFor={`${id}-sleep`}>
            Your usual sleep <span className="font-normal text-ink-faint">(optional)</span>
            <input id={`${id}-sleep`} value={sleep} maxLength={200} placeholder="e.g. Usually 23:30 to 07:00" onChange={(e) => setSleep(e.target.value)} className={field} />
          </label>
          <label className="block text-sm font-medium text-ink" htmlFor={`${id}-move`}>
            How you usually move <span className="font-normal text-ink-faint">(optional)</span>
            <input id={`${id}-move`} value={movement} maxLength={200} placeholder="e.g. Walk to work, gym once a week" onChange={(e) => setMovement(e.target.value)} className={field} />
          </label>
        </section>
      )}

      {step === 3 && (
        <section>
          <h2 ref={heading} tabIndex={-1} className={h}>
            What you can add
          </h2>
          <ul className="mt-5 space-y-4">
            <li className="rounded-2xl bg-mist-soft/60 p-4">
              <p className="font-semibold text-ink">Blood test reports</p>
              <p className="mt-1 text-sm text-ink-soft">A digital PDF from your lab. Clarity reads each result with the range your lab printed. Scanned or photographed reports can&apos;t be read yet.</p>
            </li>
            <li className="rounded-2xl bg-mist-soft/60 p-4">
              <p className="font-semibold text-ink">Apple Health export</p>
              <p className="mt-1 text-sm text-ink-soft">The export.xml file from the Health app: steps, sleep, resting heart rate and heart rate variability.</p>
            </li>
          </ul>
          <p className="mt-5 text-sm text-ink-soft">You can add these from Home whenever you&apos;re ready. Nothing is needed to get started.</p>
        </section>
      )}

      {step === 4 && (
        <section>
          <h2 ref={heading} tabIndex={-1} className={h}>
            Your data, and what to expect
          </h2>
          <ul className="mt-5 space-y-3 text-ink-soft">
            <li>
              <span className="font-semibold text-ink">It&apos;s yours.</span> Your health information is tied to your account, and only you can see it.
            </li>
            <li>
              <span className="font-semibold text-ink">It&apos;s information, not a diagnosis.</span> Clarity explains your results and suggests sensible next steps. Anything flagged is worth discussing with a healthcare professional.
            </li>
            <li>
              <span className="font-semibold text-ink">Missing isn&apos;t normal.</span> If something wasn&apos;t measured, Clarity says so rather than assuming it&apos;s fine.
            </li>
            <li>
              <span className="font-semibold text-ink">You stay in control.</span> You can correct values that were read wrongly, export everything, or delete your health data from Profile.
            </li>
          </ul>
        </section>
      )}

      {step === 5 && (
        <section>
          <h2 ref={heading} tabIndex={-1} className={h}>
            You&apos;re all set{name.trim() ? `, ${name.trim().split(/\s/)[0]}` : ""}.
          </h2>
          <p className="mt-4 text-ink-soft">Next, add a blood test report or an Apple Health export from Home, or just ask Clarity a question.</p>
        </section>
      )}

      {error && (
        <p role="alert" className="mt-6 rounded-2xl bg-coral-soft px-4 py-3 text-sm text-coral-ink">
          {error}
        </p>
      )}

      <div className="mt-10 flex items-center justify-between gap-3">
        {step > 0 ? (
          <Button type="button" variant="secondary" onClick={() => setStep((s) => s - 1)} disabled={busy}>
            Back
          </Button>
        ) : (
          <span />
        )}
        {step < STEPS.length - 1 ? (
          <Button type="button" onClick={() => setStep((s) => s + 1)} disabled={busy || (step === 1 && yearInvalid)}>
            {step === 0 ? "Get started" : "Continue"}
          </Button>
        ) : (
          <Button type="button" onClick={complete} disabled={busy}>
            {busy ? "Saving…" : "Go to Clarity"}
          </Button>
        )}
      </div>
    </div>
  );
}
