import Link from "next/link";
import type { TodaysThree } from "@/server/today/todays-three";

/** Home's main block: up to three actions for today, each with why and the data behind it. */
export function TodaysThreeCard({ data }: { data: TodaysThree }) {
  const { actions, insufficient } = data;
  return (
    <section aria-labelledby="today-title" className="rounded-[1.5rem] bg-white p-5 shadow-[var(--shadow-soft)] ring-1 ring-line sm:p-6" data-testid="todays-three">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="today-title" className="font-display text-2xl tracking-tight text-ink">
          {actions.length ? `Today's ${actions.length === 1 ? "step" : actions.length}` : "Today"}
        </h2>
        <Link href="/app/insights" className="text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4">
          See all your results
        </Link>
      </div>
      {actions.length === 0 ? (
        <p className="mt-2 text-sm text-ink-soft" data-testid="todays-three-empty">
          {insufficient}
        </p>
      ) : (
        <>
          <p className="mt-1 text-sm text-ink-soft">
            {actions.length < 3 ? `Only ${actions.length === 1 ? "one step is" : "two steps are"} supported by your data right now, so that's all Clarity suggests.` : "Chosen from your own data. Each one shows why."}
          </p>
          <ol className="mt-4 space-y-3">
            {actions.map((a, i) => (
              <li
                key={a.id}
                data-testid="today-action"
                className={a.safety ? "rounded-2xl bg-coral-soft/60 p-4 ring-1 ring-coral/40" : "rounded-2xl bg-canvas p-4 ring-1 ring-line"}
              >
                <div className="flex items-start gap-3">
                  <span aria-hidden className={a.safety ? "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-coral text-sm font-semibold text-white" : "mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-white"}>
                    {i + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-semibold text-ink">{a.title}</h3>
                    <p className="mt-1 text-sm text-ink-soft">{a.step}</p>
                    <p className="mt-2 text-sm text-ink">{a.why}</p>
                    {a.evidence.length > 0 && (
                      <details className="mt-2 text-sm">
                        <summary className="cursor-pointer font-semibold text-teal-ink">Based on</summary>
                        <ul className="mt-2 space-y-1 text-ink-soft">
                          {a.evidence.map((e) => (
                            <li key={`${e.label}-${e.detail}`}>
                              <span className="font-medium text-ink">{e.label}:</span> {e.detail}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                    <Link
                      href={a.cta.href}
                      className="mt-3 inline-flex h-9 items-center rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-teal-ink"
                    >
                      {a.cta.label}
                    </Link>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
