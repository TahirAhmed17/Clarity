import type { FoodExclusion, MealSlot } from "@/lib/domain";

/**
 * Curated meal ideas for Food Intelligence (M6.5). SAMPLE ideas written by Clarity, not by a dietitian.
 *
 * Rules:
 * - No calorie or nutrient numbers: Clarity doesn't estimate them, so it doesn't show them.
 * - Every tag maps to a curated evidence note (TAG_EVIDENCE) whose text supports the sentence shown.
 * - `contains` is conservative: if an ingredient often contains an allergen (oats → gluten), it's listed.
 */

export type MealTag =
  | "wholegrain"
  | "fibre"
  | "pulses"
  | "vegetables"
  | "fruit"
  | "oily_fish"
  | "omega3_plant"
  | "nuts_seeds"
  | "unsaturated_fat"
  | "iron_source"
  | "b12_source"
  | "vitamin_d_source";

export type Contains = FoodExclusion | "meat" | "honey";

export interface MealIdea {
  id: string;
  name: string;
  slot: MealSlot;
  description: string;
  ingredients: string[];
  contains: Contains[];
  tags: MealTag[];
}

/** What each tag means for the explanation, and the curated note that supports it. */
export const TAG_EVIDENCE: Record<MealTag, { sentence: string; evidenceIds: string[] }> = {
  wholegrain: { sentence: "Wholegrains are one of the main fibre sources WHO guidance encourages.", evidenceIds: ["who-healthy-diet-1"] },
  fibre: { sentence: "WHO advises plenty of naturally occurring fibre.", evidenceIds: ["who-healthy-diet-1"] },
  pulses: { sentence: "Pulses (beans, lentils, chickpeas) are a fibre source in WHO guidance.", evidenceIds: ["who-healthy-diet-1"] },
  vegetables: { sentence: "WHO advises eating plenty of vegetables.", evidenceIds: ["who-healthy-diet-1"] },
  fruit: { sentence: "WHO advises eating plenty of fruit.", evidenceIds: ["who-healthy-diet-1"] },
  oily_fish: { sentence: "UK cholesterol guidance suggests more oily fish, a source of the omega-3s EPA and DHA.", evidenceIds: ["nhs-lower-cholesterol-1", "nccih-omega3-1"] },
  omega3_plant: { sentence: "Flaxseed, chia and walnuts contain the plant omega-3 ALA.", evidenceIds: ["nccih-omega3-1"] },
  nuts_seeds: { sentence: "UK cholesterol guidance includes nuts and seeds among foods to eat more of.", evidenceIds: ["nhs-lower-cholesterol-1"] },
  unsaturated_fat: { sentence: "Guidance favours unsaturated fats such as olive or rapeseed oil over saturated fats.", evidenceIds: ["who-healthy-diet-1", "nhs-lower-cholesterol-1"] },
  iron_source: { sentence: "MedlinePlus lists beans, lentils, spinach and lean meat among foods that contain iron.", evidenceIds: ["mp-iron-1"] },
  b12_source: { sentence: "Fish, meat, eggs and dairy are sources of vitamin B12.", evidenceIds: ["mp-b-vitamins-1"] },
  vitamin_d_source: { sentence: "Oily fish and egg yolks are among the few foods with natural vitamin D.", evidenceIds: ["mp-vitamin-d-1"] },
};

export const MEAL_IDEAS: MealIdea[] = [
  // ---- Breakfast ----
  { id: "porridge-berries-flax", name: "Porridge with berries and ground flaxseed", slot: "breakfast", description: "Oats cooked in an oat drink, topped with berries and a spoon of ground flaxseed.", ingredients: ["rolled oats", "oat drink", "berries", "ground flaxseed"], contains: ["gluten"], tags: ["wholegrain", "fibre", "fruit", "omega3_plant"] },
  { id: "toast-beans-tomatoes", name: "Wholegrain toast with beans and grilled tomatoes", slot: "breakfast", description: "Baked beans and grilled tomatoes on wholegrain toast.", ingredients: ["wholegrain bread", "baked beans", "tomatoes"], contains: ["gluten"], tags: ["wholegrain", "pulses", "fibre", "vegetables"] },
  { id: "yoghurt-walnuts-fruit", name: "Natural yoghurt with walnuts and fruit", slot: "breakfast", description: "Plain yoghurt with chopped fruit and a few walnuts.", ingredients: ["natural yoghurt", "fruit", "walnuts"], contains: ["dairy", "nuts"], tags: ["fruit", "nuts_seeds", "omega3_plant", "b12_source"] },
  { id: "spinach-omelette", name: "Spinach and mushroom omelette", slot: "breakfast", description: "Two-egg omelette with spinach and mushrooms, cooked in a little rapeseed oil.", ingredients: ["eggs", "spinach", "mushrooms", "rapeseed oil"], contains: ["egg"], tags: ["vegetables", "b12_source", "vitamin_d_source", "unsaturated_fat"] },
  { id: "chia-soya-pudding", name: "Chia pudding with soya yoghurt and berries", slot: "breakfast", description: "Chia seeds soaked overnight in soya yoghurt, topped with berries.", ingredients: ["chia seeds", "soya yoghurt", "berries"], contains: ["soy"], tags: ["fibre", "fruit", "omega3_plant", "nuts_seeds"] },

  // ---- Lunch ----
  { id: "lentil-veg-soup", name: "Lentil and vegetable soup with wholegrain bread", slot: "lunch", description: "Red lentils simmered with carrots, celery and onion, with a slice of wholegrain bread.", ingredients: ["red lentils", "carrots", "celery", "onion", "wholegrain bread"], contains: ["gluten"], tags: ["pulses", "fibre", "vegetables", "wholegrain", "iron_source"] },
  { id: "salmon-quinoa-salad", name: "Salmon, quinoa and green salad", slot: "lunch", description: "Cooked salmon on quinoa and leaves, with an olive-oil dressing.", ingredients: ["salmon", "quinoa", "salad leaves", "olive oil"], contains: ["fish"], tags: ["oily_fish", "vitamin_d_source", "b12_source", "unsaturated_fat", "vegetables"] },
  { id: "chickpea-wrap", name: "Chickpea and roasted vegetable wrap", slot: "lunch", description: "A wholegrain wrap with roasted peppers, chickpeas and hummus.", ingredients: ["wholegrain wrap", "chickpeas", "peppers", "hummus"], contains: ["gluten", "sesame"], tags: ["pulses", "fibre", "vegetables", "wholegrain"] },
  { id: "bean-chilli-rice", name: "Three-bean chilli with brown rice", slot: "lunch", description: "Kidney, black and pinto beans in a tomato chilli sauce, with brown rice.", ingredients: ["kidney beans", "black beans", "pinto beans", "chopped tomatoes", "onion", "brown rice"], contains: [], tags: ["pulses", "fibre", "vegetables", "wholegrain", "iron_source"] },
  { id: "tuna-butterbean-salad", name: "Tuna, butter bean and tomato salad", slot: "lunch", description: "Tuna, butter beans, tomatoes and red onion with an olive-oil dressing.", ingredients: ["tuna", "butter beans", "tomatoes", "red onion", "olive oil"], contains: ["fish"], tags: ["pulses", "vegetables", "b12_source", "unsaturated_fat"] },

  // ---- Dinner ----
  { id: "tofu-stir-fry", name: "Tofu and vegetable stir-fry with brown rice", slot: "dinner", description: "Tofu with broccoli, peppers and pak choi, cooked in rapeseed oil, with brown rice.", ingredients: ["tofu", "broccoli", "peppers", "pak choi", "rapeseed oil", "brown rice"], contains: ["soy"], tags: ["vegetables", "wholegrain", "unsaturated_fat"] },
  { id: "baked-mackerel", name: "Baked mackerel with new potatoes and greens", slot: "dinner", description: "Mackerel fillets baked with lemon, with new potatoes and green beans.", ingredients: ["mackerel", "new potatoes", "green beans", "lemon"], contains: ["fish"], tags: ["oily_fish", "vitamin_d_source", "b12_source", "vegetables"] },
  { id: "chicken-traybake", name: "Chicken and vegetable traybake", slot: "dinner", description: "Chicken thighs roasted with peppers, red onion and courgette in olive oil.", ingredients: ["chicken", "peppers", "red onion", "courgette", "olive oil"], contains: ["meat"], tags: ["vegetables", "b12_source", "unsaturated_fat"] },
  { id: "lentil-dhal", name: "Red lentil dhal with spinach and brown rice", slot: "dinner", description: "Red lentils cooked with spices and spinach, served with brown rice.", ingredients: ["red lentils", "spinach", "onion", "garlic", "spices", "brown rice"], contains: [], tags: ["pulses", "fibre", "vegetables", "wholegrain", "iron_source"] },
  { id: "wholewheat-pasta-beans", name: "Wholewheat pasta with tomato, beans and vegetables", slot: "dinner", description: "Wholewheat pasta in a tomato sauce with cannellini beans, courgette and spinach.", ingredients: ["wholewheat pasta", "chopped tomatoes", "cannellini beans", "courgette", "spinach"], contains: ["gluten"], tags: ["wholegrain", "pulses", "fibre", "vegetables"] },

  // ---- Snacks ----
  { id: "fruit-nuts", name: "A piece of fruit and a few unsalted nuts", slot: "snack", description: "An apple or pear with a small handful of unsalted nuts.", ingredients: ["fruit", "unsalted nuts"], contains: ["nuts"], tags: ["fruit", "nuts_seeds"] },
  { id: "veg-sticks-hummus", name: "Vegetable sticks with hummus", slot: "snack", description: "Carrot, cucumber and pepper sticks with hummus.", ingredients: ["carrots", "cucumber", "peppers", "hummus"], contains: ["sesame"], tags: ["vegetables", "pulses"] },
  { id: "oatcakes-peanut-butter", name: "Oatcakes with peanut butter", slot: "snack", description: "Two oatcakes with a thin layer of peanut butter.", ingredients: ["oatcakes", "peanut butter"], contains: ["gluten", "peanuts"], tags: ["wholegrain", "fibre"] },
  { id: "roasted-chickpeas", name: "Roasted chickpeas", slot: "snack", description: "Chickpeas roasted with a little olive oil and paprika.", ingredients: ["chickpeas", "olive oil", "paprika"], contains: [], tags: ["pulses", "fibre", "unsaturated_fat"] },
];
