import { MEAL_IDEAS, TAG_EVIDENCE, type Contains, type MealIdea, type MealTag } from "@/data/food/catalogue";
import type { DietPattern, FoodPreferences, MealLog, MealSlot } from "@/lib/domain";

/**
 * Food Intelligence (M6.5). Deterministic and preference-aware.
 *
 * Safety rules:
 * - Dietary pattern and exclusions are HARD filters: an excluded food is never suggested.
 * - No calories, portions or nutrient numbers, no weight-loss targets, no "diets".
 * - Goals reorder ideas within general healthy-eating guidance. A lab result never produces a
 *   therapeutic diet; it's shown as context with a pointer to a professional.
 * - Explanations come only from TAG_EVIDENCE sentences, each backed by a curated note.
 * Methodology: docs/food-intelligence-methodology.md
 */

export const FOOD_METHOD_VERSION = "food-intelligence-0.1";

/** What each pattern rules out. */
const PATTERN_EXCLUDES: Record<DietPattern, Contains[]> = {
  none: [],
  pescatarian: ["meat", "pork"],
  vegetarian: ["meat", "pork", "fish", "shellfish"],
  vegan: ["meat", "pork", "fish", "shellfish", "dairy", "egg", "honey"],
};

/**
 * Goals that reorder ideas, with the tags they favour (general guidance, not treatment).
 * Only goals with a food link in the curated evidence are listed: cholesterol maps to the NHS
 * "food changes for cholesterol" note. There is deliberately no "energy" focus, because no
 * curated note links particular foods to energy.
 */
const GOAL_FOCUS: { id: string; words: RegExp; label: string; tags: MealTag[] }[] = [
  { id: "cholesterol", words: /cholesterol|heart|lipid/i, label: "your goal about cholesterol", tags: ["fibre", "wholegrain", "pulses", "oily_fish", "nuts_seeds", "unsaturated_fat", "omega3_plant"] },
];

export interface Suggestion {
  meal: MealIdea;
  score: number;
  reasons: string[];
  evidenceIds: string[];
}

export interface FoodContext {
  /** Context notes, never instructions. */
  notes: string[];
  focus: { id: string; label: string }[];
}

export function excludedBy(meal: MealIdea, prefs: FoodPreferences): string | null {
  const banned = new Set<Contains>([...PATTERN_EXCLUDES[prefs.pattern], ...prefs.exclusions]);
  const hit = meal.contains.find((c) => banned.has(c));
  if (hit) return `contains ${hit}`;
  const text = `${meal.name} ${meal.ingredients.join(" ")}`.toLowerCase();
  const dislike = prefs.dislikes.map((d) => d.trim().toLowerCase()).find((d) => d.length >= 3 && text.includes(d));
  return dislike ? `you said you don't like ${dislike}` : null;
}

export function allowedMeals(prefs: FoodPreferences) {
  return MEAL_IDEAS.filter((m) => !excludedBy(m, prefs));
}

export function foodContext(goals: string[], flagged: { code: string | null; name: string; status: "above" | "below" }[]): FoodContext {
  const focus = GOAL_FOCUS.filter((g) => goals.some((goal) => g.words.test(goal))).map((g) => ({ id: g.id, label: g.label }));
  const notes: string[] = [];
  const lipids = flagged.filter((f) => f.code && ["LDL", "CHOL_TOTAL", "TRIG", "NON_HDL"].includes(f.code));
  if (lipids.length) {
    notes.push(`${lipids.map((f) => f.name).join(" and ")} ${lipids.length === 1 ? "is" : "are"} outside your lab's range. These ideas follow general healthy-eating guidance; they aren't a treatment. A professional can advise on what's right for you.`);
  }
  if (flagged.some((f) => f.code === "FERRITIN" && f.status === "below")) {
    notes.push("Ferritin is below your lab's range. Some ideas contain iron, but low ferritin needs a professional to find the cause; food changes aren't a substitute for that.");
  }
  return { notes, focus };
}

export function suggest(prefs: FoodPreferences, goals: string[], slot?: MealSlot): Suggestion[] {
  const focus = GOAL_FOCUS.filter((g) => goals.some((goal) => g.words.test(goal)));
  return allowedMeals(prefs)
    .filter((m) => !slot || m.slot === slot)
    .map((meal) => {
      const reasons: string[] = [];
      let score = meal.tags.length; // breadth of general-guidance features
      for (const f of focus) {
        const matched = meal.tags.filter((t) => f.tags.includes(t));
        if (matched.length) {
          score += matched.length * 2;
          reasons.push(`Fits ${f.label}.`);
        }
      }
      const tagReasons = meal.tags.map((t) => TAG_EVIDENCE[t].sentence);
      return {
        meal,
        score,
        reasons: [...reasons, ...[...new Set(tagReasons)].slice(0, 3)],
        evidenceIds: [...new Set(meal.tags.flatMap((t) => TAG_EVIDENCE[t].evidenceIds))],
      };
    })
    .sort((a, b) => b.score - a.score || a.meal.id.localeCompare(b.meal.id));
}

/** Other allowed ideas for the same meal slot, sharing at least one feature. */
export function alternatives(mealId: string, prefs: FoodPreferences, limit = 2) {
  const meal = MEAL_IDEAS.find((m) => m.id === mealId);
  if (!meal) return [];
  return allowedMeals(prefs)
    .filter((m) => m.id !== mealId && m.slot === meal.slot && m.tags.some((t) => meal.tags.includes(t)))
    .sort((a, b) => b.tags.filter((t) => meal.tags.includes(t)).length - a.tags.filter((t) => meal.tags.includes(t)).length || a.id.localeCompare(b.id))
    .slice(0, limit);
}

export const SLOTS: MealSlot[] = ["breakfast", "lunch", "dinner", "snack"];

export interface PlanDay {
  day: number;
  meals: { slot: MealSlot; meal: MealIdea | null }[];
}

/** A simple 3-day plan: best-ranked ideas per slot, rotated so nothing repeats while choices last. */
export function mealPlan(prefs: FoodPreferences, goals: string[], days = 3): PlanDay[] {
  const bySlot = new Map(SLOTS.map((slot) => [slot, suggest(prefs, goals, slot).map((s) => s.meal)]));
  return Array.from({ length: days }, (_, d) => ({
    day: d + 1,
    meals: SLOTS.map((slot) => {
      const list = bySlot.get(slot)!;
      return { slot, meal: list.length ? list[d % list.length] : null };
    }),
  }));
}

/** Ingredients for a plan, deduplicated, with how many meals use each. No quantities. */
export function shoppingList(plan: PlanDay[]) {
  const counts = new Map<string, number>();
  for (const day of plan) for (const { meal } of day.meals) if (meal) for (const i of meal.ingredients) counts.set(i, (counts.get(i) ?? 0) + 1);
  return [...counts.entries()].map(([item, meals]) => ({ item, meals })).sort((a, b) => a.item.localeCompare(b.item));
}

/** Recent meal history summary: counts only, no nutrition estimates. */
export function historySummary(logs: MealLog[], asOf: string, days = 7) {
  const from = new Date(Date.parse(asOf.slice(0, 10)) - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const recent = logs.filter((l) => l.eatenOn >= from && l.eatenOn <= asOf.slice(0, 10));
  const fromIdeas = recent.filter((l) => l.mealId).length;
  return { days, logged: recent.length, fromIdeas, own: recent.length - fromIdeas };
}
