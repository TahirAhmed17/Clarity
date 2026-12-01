import { z } from "zod";
import { getRepository } from "@/server/data";
import { errorResponse, json } from "@/server/http";
import { requireProfileId } from "@/server/session";

const EXCLUSIONS = ["dairy", "egg", "gluten", "nuts", "peanuts", "fish", "shellfish", "soy", "sesame", "pork", "alcohol"] as const;
const Body = z.object({
  pattern: z.enum(["none", "vegetarian", "vegan", "pescatarian"]),
  exclusions: z.array(z.enum(EXCLUSIONS)).max(EXCLUSIONS.length),
  dislikes: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
});

/** PUT the current profile's dietary pattern, exclusions and dislikes (M6.5). */
export async function PUT(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: "Choose a dietary pattern and valid exclusions." } }, 400);
  try {
    const repo = await getRepository();
    const saved = await repo.setFoodPreferences((await requireProfileId()), { ...parsed.data, exclusions: [...new Set(parsed.data.exclusions)] });
    return json({ preferences: saved });
  } catch (err) {
    return errorResponse(err, "food.preferences");
  }
}
