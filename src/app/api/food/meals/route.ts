import { connection } from "next/server";
import { z } from "zod";
import { MEAL_IDEAS } from "@/data/food/catalogue";
import { getRepository } from "@/server/data";
import { errorResponse, json } from "@/server/http";
import { requireProfileId } from "@/server/session";

const Body = z.object({
  eatenOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  slot: z.enum(["breakfast", "lunch", "dinner", "snack"]),
  mealId: z.string().max(80).nullable().optional(),
  description: z.string().trim().max(200).optional(),
});

/** GET recent meal logs for the current profile. */
export async function GET() {
  await connection();
  try {
    const repo = await getRepository();
    return json({ meals: (await repo.listMealLogs((await requireProfileId()))).slice(0, 50) });
  } catch (err) {
    return errorResponse(err, "food.meals.list");
  }
}

/** POST a meal: either one of Clarity's ideas (mealId) or the person's own description. No nutrition values. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: "Send a date, a meal slot and a meal." } }, 400);
  const idea = parsed.data.mealId ? MEAL_IDEAS.find((m) => m.id === parsed.data.mealId) : null;
  if (parsed.data.mealId && !idea) return json({ error: { code: "unknown_meal", message: "That meal idea doesn't exist." } }, 400);
  const description = idea?.name ?? parsed.data.description;
  if (!description) return json({ error: { code: "bad_request", message: "Describe the meal or choose one of the ideas." } }, 400);
  const today = new Date().toISOString().slice(0, 10);
  if (parsed.data.eatenOn > today) return json({ error: { code: "bad_request", message: "Meals can't be logged for a future date." } }, 400);
  try {
    const repo = await getRepository();
    const meal = await repo.addMealLog((await requireProfileId()), { eatenOn: parsed.data.eatenOn, slot: parsed.data.slot, mealId: idea?.id ?? null, description });
    return json({ meal }, 201);
  } catch (err) {
    return errorResponse(err, "food.meals.add");
  }
}
