import { z } from "zod";
import { requireIdentity } from "@/server/auth/identity";
import { getRepository } from "@/server/data";
import { errorResponse, json } from "@/server/http";

const THIS_YEAR = new Date().getFullYear();

/** Only fields the existing app already uses. Everything is optional, so any step can be skipped. */
const Profile = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  birthYear: z.number().int().min(1900).max(THIS_YEAR - 13).nullable().optional(),
  sexAtBirth: z.enum(["female", "male", "intersex"]).nullable().optional(),
  goals: z.array(z.string().trim().min(1).max(120)).max(5).optional(),
  routine: z.partialRecord(z.enum(["sleep", "movement", "nutrition", "work"]), z.string().trim().max(200)).optional(),
});

const Body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("complete"), profile: Profile.default({}) }),
  z.object({ action: z.literal("skip") }),
]);

/** POST { action: "complete", profile } | { action: "skip" } — saves onboarding for the signed-in user. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: "Please check the details and try again." } }, 400);
  try {
    const identity = await requireIdentity();
    if (identity.kind !== "user") return json({ error: { code: "not_available", message: "Onboarding is for signed-in accounts." } }, 404);
    const repo = await getRepository();
    if (parsed.data.action === "complete") {
      const p = parsed.data.profile;
      const routine = p.routine ? Object.fromEntries(Object.entries(p.routine).filter(([, v]) => v)) : undefined;
      await repo.updateProfile(identity.profileId, {
        ...(p.displayName ? { displayName: p.displayName } : {}),
        ...(p.birthYear !== undefined ? { birthYear: p.birthYear } : {}),
        ...(p.sexAtBirth !== undefined ? { sexAtBirth: p.sexAtBirth } : {}),
        ...(p.goals ? { goals: [...new Set(p.goals)] } : {}),
        ...(routine ? { routine } : {}),
      });
    }
    const state = await repo.setOnboarding(identity.profileId, parsed.data.action === "complete" ? "completed" : "skipped");
    return json({ onboarding: state, redirectTo: "/app" });
  } catch (err) {
    return errorResponse(err, "onboarding");
  }
}
