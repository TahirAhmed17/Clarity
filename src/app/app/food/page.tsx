import type { Metadata } from "next";
import { Suspense } from "react";
import { EvidenceList } from "@/components/features/evidence-list";
import { FoodPreferencesForm, OwnMealForm } from "@/components/features/food-forms";
import { PostButton } from "@/components/features/post-button";
import { Badge, Card, Disclaimer, PageHeader, ProvenanceTag } from "@/components/ui/primitives";
import { evidenceRefs } from "@/server/evidence/refs";
import { alternatives, foodContext, historySummary, mealPlan, shoppingList, SLOTS, suggest } from "@/server/food/engine";
import { loadSnapshot } from "@/server/insights/snapshot";
import { calculateClarityScore } from "@/server/score/clarity-score";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Food" };

const SLOT_LABEL = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snack" } as const;

async function FoodContent() {
  const { repo, profileId } = await loadPageData();
  const today = new Date().toISOString().slice(0, 10);
  const [snap, prefs, meals] = await Promise.all([loadSnapshot(repo, profileId), repo.getFoodPreferences(profileId), repo.listMealLogs(profileId)]);
  const goals = snap.profile.goals;
  const flagged = calculateClarityScore(snap, today).flagged;
  const ctx = foodContext(goals, flagged);
  const plan = mealPlan(prefs, goals);
  const list = shoppingList(plan);
  const hist = historySummary(meals, today);

  return (
    <div className="space-y-10">
      <Card>
        <h2 className="font-display text-2xl text-ink">Your preferences</h2>
        <p className="mt-1 mb-4 text-sm text-ink-soft">Anything you rule out here is never suggested. Clarity can&apos;t check product labels, so always check them yourself if you have an allergy.</p>
        <FoodPreferencesForm initial={prefs} />
      </Card>

      {(ctx.notes.length > 0 || ctx.focus.length > 0 || snap.profile.routine.nutrition) && (
        <section aria-labelledby="context-heading" className="space-y-2">
          <h2 id="context-heading" className="font-display text-2xl text-ink">
            What these ideas take into account
          </h2>
          <ul className="space-y-2 text-sm">
            {ctx.focus.map((f) => (
              <li key={f.id} className="rounded-2xl bg-white px-4 py-3 ring-1 ring-line">
                Ideas that fit {f.label} come first. <ProvenanceTag kind="user_provided" />
              </li>
            ))}
            {snap.profile.routine.nutrition && (
              <li className="rounded-2xl bg-white px-4 py-3 ring-1 ring-line">
                You told us: &ldquo;{snap.profile.routine.nutrition}&rdquo;. <ProvenanceTag kind="user_provided" />
              </li>
            )}
            {ctx.notes.map((n) => (
              <li key={n} className="rounded-2xl bg-coral-soft/60 px-4 py-3 text-coral-ink">
                {n}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="ideas-heading">
        <div className="flex flex-wrap items-center gap-2">
          <h2 id="ideas-heading" className="font-display text-2xl text-ink">
            Meal ideas
          </h2>
          <Badge tone="coral">SAMPLE ideas by Clarity, not a dietitian</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-soft">Ordinary meals in line with general healthy-eating guidance. No calorie counts, portions or diets.</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {SLOTS.map((slot) => {
            const ideas = suggest(prefs, goals, slot).slice(0, 2);
            return (
              <Card key={slot}>
                <h3 className="font-semibold text-ink">{SLOT_LABEL[slot]}</h3>
                {ideas.length === 0 ? (
                  <p className="mt-2 text-sm text-ink-soft">None of Clarity&apos;s ideas fit your preferences for this meal. Log your own below.</p>
                ) : (
                  <ul className="hairline mt-1">
                    {ideas.map((s) => {
                      const alts = alternatives(s.meal.id, prefs);
                      return (
                        <li key={s.meal.id} className="py-3" data-meal={s.meal.id}>
                          <p className="font-medium text-ink">{s.meal.name}</p>
                          <p className="text-sm text-ink-soft">{s.meal.description}</p>
                          <ul className="mt-1 list-disc pl-5 text-xs text-ink-soft">
                            {s.reasons.map((r) => (
                              <li key={r}>{r}</li>
                            ))}
                          </ul>
                          {alts.length > 0 && <p className="mt-1 text-xs text-ink-faint">Swap for: {alts.map((a) => a.name).join(" · ")}</p>}
                          <details className="mt-1 text-xs">
                            <summary className="cursor-pointer text-teal-ink">Sources</summary>
                            <div className="mt-1">
                              <EvidenceList items={evidenceRefs(s.evidenceIds)} />
                            </div>
                          </details>
                          <div className="mt-2">
                            <PostButton url="/api/food/meals" body={{ eatenOn: today, slot, mealId: s.meal.id }} label="I had this today" pendingLabel="Logging…" variant="secondary" className="h-8 px-3 text-xs" />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="plan-heading">
        <h2 id="plan-heading" className="font-display text-2xl text-ink">
          A 3-day plan
        </h2>
        <p className="mt-1 text-sm text-ink-soft">Rotates your best-matching ideas so nothing repeats while there are choices. It&apos;s a starting point, not a diet.</p>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="text-xs text-ink-faint">
              <tr>
                <th className="py-2 pr-3 font-semibold">Meal</th>
                {plan.map((d) => (
                  <th key={d.day} className="py-2 pr-3 font-semibold">
                    Day {d.day}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SLOTS.map((slot) => (
                <tr key={slot} className="border-t border-line align-top">
                  <th className="py-2 pr-3 font-semibold text-ink">{SLOT_LABEL[slot]}</th>
                  {plan.map((d) => (
                    <td key={d.day} className="py-2 pr-3 text-ink-soft">
                      {d.meals.find((m) => m.slot === slot)?.meal?.name ?? "Your own choice"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-semibold text-teal-ink">Shopping list for these 3 days ({list.length} items)</summary>
          <ul className="mt-2 columns-2 gap-6 text-ink-soft sm:columns-3">
            {list.map((x) => (
              <li key={x.item}>
                {x.item}
                {x.meals > 1 ? <span className="text-ink-faint"> (×{x.meals} meals)</span> : null}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-faint">No quantities: they depend on how many people you&apos;re cooking for.</p>
        </details>
      </section>

      <section aria-labelledby="history-heading">
        <h2 id="history-heading" className="font-display text-2xl text-ink">
          Meal history
        </h2>
        <p className="mt-1 text-sm text-ink-soft">
          {hist.logged} meal{hist.logged === 1 ? "" : "s"} logged in the last {hist.days} days ({hist.fromIdeas} from Clarity&apos;s ideas, {hist.own} your own). Clarity doesn&apos;t estimate calories or nutrients.
        </p>
        <Card className="mt-4">
          <OwnMealForm today={today} />
          {meals.length > 0 && (
            <ul className="hairline mt-4 text-sm">
              {meals.slice(0, 10).map((m) => (
                <li key={m.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="text-ink">
                    {m.description} <span className="text-ink-faint">· {SLOT_LABEL[m.slot]}</span>
                  </span>
                  <span className="flex items-center gap-2 text-ink-faint">
                    {m.eatenOn} <ProvenanceTag kind="user_provided" />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </section>

      <Disclaimer />
    </div>
  );
}

export default function FoodPage() {
  return (
    <div>
      <PageHeader title="Food">
        Meal ideas that respect how you eat, explained with the sources behind them. If you have a medical condition or a food allergy, check changes with your doctor or a dietitian.
      </PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Loading food ideas…</p>}>
        <FoodContent />
      </Suspense>
    </div>
  );
}
