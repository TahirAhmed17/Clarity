"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/primitives";
import type { DietPattern, FoodExclusion, FoodPreferences, MealSlot } from "@/lib/domain";

const PATTERNS: { id: DietPattern; label: string }[] = [
  { id: "none", label: "No pattern" },
  { id: "vegetarian", label: "Vegetarian" },
  { id: "vegan", label: "Vegan" },
  { id: "pescatarian", label: "Pescatarian" },
];
const EXCLUSIONS: { id: FoodExclusion; label: string }[] = [
  { id: "dairy", label: "Dairy" },
  { id: "egg", label: "Egg" },
  { id: "gluten", label: "Gluten" },
  { id: "nuts", label: "Tree nuts" },
  { id: "peanuts", label: "Peanuts" },
  { id: "fish", label: "Fish" },
  { id: "shellfish", label: "Shellfish" },
  { id: "soy", label: "Soy" },
  { id: "sesame", label: "Sesame" },
  { id: "pork", label: "Pork" },
  { id: "alcohol", label: "Alcohol" },
];

export function FoodPreferencesForm({ initial }: { initial: FoodPreferences }) {
  const router = useRouter();
  const [pattern, setPattern] = useState<DietPattern>(initial.pattern);
  const [exclusions, setExclusions] = useState<FoodExclusion[]>(initial.exclusions);
  const [dislikes, setDislikes] = useState(initial.dislikes.join(", "));
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setState("saving");
    const r = await fetch("/api/food/preferences", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pattern, exclusions, dislikes: dislikes.split(",").map((d) => d.trim()).filter(Boolean) }),
    });
    setState(r.ok ? "saved" : "error");
    if (r.ok) router.refresh();
  }

  return (
    <form onSubmit={save} className="space-y-4 text-sm">
      <fieldset>
        <legend className="mb-2 font-semibold text-ink">How you eat</legend>
        <div className="flex flex-wrap gap-2">
          {PATTERNS.map((p) => (
            <label key={p.id} className="flex cursor-pointer items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-line has-[:checked]:bg-mint-soft has-[:checked]:ring-teal">
              <input type="radio" name="pattern" value={p.id} checked={pattern === p.id} onChange={() => setPattern(p.id)} className="accent-[var(--color-chart-mark)]" />
              {p.label}
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 font-semibold text-ink">Never suggest (allergies, intolerances or choices)</legend>
        <div className="flex flex-wrap gap-2">
          {EXCLUSIONS.map((x) => (
            <label key={x.id} className="flex cursor-pointer items-center gap-2 rounded-full bg-white px-3 py-1.5 ring-1 ring-line has-[:checked]:bg-coral-soft has-[:checked]:ring-coral">
              <input
                type="checkbox"
                checked={exclusions.includes(x.id)}
                onChange={(e) => setExclusions((cur) => (e.target.checked ? [...cur, x.id] : cur.filter((c) => c !== x.id)))}
                className="accent-[var(--color-coral-ink)]"
              />
              {x.label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="block">
        <span className="mb-1 block font-semibold text-ink">Foods you don&apos;t like (comma-separated)</span>
        <input value={dislikes} onChange={(e) => setDislikes(e.target.value)} maxLength={400} placeholder="e.g. mushrooms, olives" className="w-full max-w-md rounded-xl bg-white px-3 py-2 ring-1 ring-line outline-none focus:ring-teal-ink" />
      </label>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : "Save preferences"}
        </Button>
        <span role="status" className="text-ink-soft">
          {state === "saved" ? "Saved. Suggestions updated." : state === "error" ? "Couldn't save. Try again." : ""}
        </span>
      </div>
    </form>
  );
}

export function OwnMealForm({ today }: { today: string }) {
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [slot, setSlot] = useState<MealSlot>("lunch");
  const [eatenOn, setEatenOn] = useState(today);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const r = await fetch("/api/food/meals", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ eatenOn, slot, description }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return setError(j?.error?.message ?? "Couldn't log the meal.");
    setDescription("");
    router.refresh();
  }

  const field = "rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-line outline-none focus:ring-teal-ink";
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2 text-sm">
      <label className="flex min-w-56 flex-1 flex-col gap-1">
        <span className="font-semibold text-ink">What you ate</span>
        <input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={200} required placeholder="e.g. Cheese sandwich and an apple" className={field} />
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-ink">Meal</span>
        <select value={slot} onChange={(e) => setSlot(e.target.value as MealSlot)} className={field}>
          <option value="breakfast">Breakfast</option>
          <option value="lunch">Lunch</option>
          <option value="dinner">Dinner</option>
          <option value="snack">Snack</option>
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="font-semibold text-ink">Date</span>
        <input type="date" value={eatenOn} max={today} onChange={(e) => setEatenOn(e.target.value)} className={field} />
      </label>
      <Button type="submit">Log meal</Button>
      {error && <p className="w-full text-coral-ink">{error}</p>}
    </form>
  );
}
