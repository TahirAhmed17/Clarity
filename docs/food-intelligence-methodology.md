# Food intelligence methodology

**Version:** `food-intelligence-0.1` (`src/server/food/engine.ts`, catalogue `src/data/food/catalogue.ts`).

## What it is

Preference-aware, evidence-backed meal ideas, alternatives, a simple 3-day plan, a shopping list without quantities, and meal history. The **19 meal ideas** are SAMPLE ideas written by Clarity, **not by a dietitian**, and the app says so.

## Safety rules (implemented and tested)

| Rule | How |
| --- | --- |
| Restrictions are absolute | The dietary pattern (vegetarian, vegan, pescatarian) and exclusions (dairy, egg, gluten, tree nuts, peanuts, fish, shellfish, soy, sesame, pork, alcohol) are **hard filters**. An excluded food is never suggested, not even in alternatives or the plan. If nothing fits a meal, the plan says *"Your own choice"* rather than breaking a rule. |
| Conservative allergen tags | An ingredient that often contains an allergen is tagged with it (oats → gluten). The app tells people to check product labels themselves. |
| No fabricated nutrition | **No calories, portions, grams or nutrient values** anywhere. A test scans the catalogue. |
| No extreme or weight-loss diets | Ordinary meals only, with no targets or "diets"; a test scans for weight-loss, detox and fasting wording. |
| No therapeutic diets from a lab result | Lab results **never** reorder or restrict ideas. An out-of-range lipid or a low ferritin adds a **context note** saying the ideas aren't a treatment and pointing to a professional. |
| Evidence-backed explanations only | Each meal has tags; each tag maps to one sentence backed by a curated evidence note (`TAG_EVIDENCE`). A test checks every note id exists. |
| Goals reorder only where the evidence links food to the goal | Only *cholesterol* (the NHS *Food changes for cholesterol* note) reorders ideas. There's deliberately no *energy* focus, because no curated note links particular foods to energy. |

## Ranking

score = number of general-guidance features (tags) + 2 × each tag matching a goal focus. Ties are broken by id, so the result is deterministic. Each idea shows *"Fits your goal about cholesterol."* when relevant, plus up to three evidence sentences and their sources.

## Evidence used

WHO *Healthy diet* (fruit, vegetables, fibre, wholegrains, pulses, unsaturated fats); NHS *How to lower your cholesterol* (oily fish, olive or rapeseed oil, wholegrains, nuts and seeds); NCCIH *Omega-3* (oily fish, flaxseed, chia, walnuts); MedlinePlus iron, B12 and vitamin D food sources.

## Plan, shopping list, history

- **3-day plan:** best-ranked allowed ideas per meal, rotated so nothing repeats while there are choices.
- **Shopping list:** ingredients deduplicated with how many meals use each, and **no quantities**.
- **Meal history:** stored in `meal_logs` (owner-only RLS). Entries are either a catalogue idea or the person's own words, with no nutrition estimates. They're included in the data export and removed by *Delete my health data* (as are the food preferences).
