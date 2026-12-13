import { z } from "zod";
import { emergencyKind } from "@/server/ai/emergency";
import { isMedicationQuestion } from "@/server/ai/medication-handoff";
import { checkAiLimit } from "@/server/rate-limit";
import { mediaAvailability } from "@/server/ai/media";
import { needsTranslation, respondInAnyLanguage } from "@/server/ai/language";
import { getEnv } from "@/server/config/env";
import { getRepository } from "@/server/data";
import { getRetriever } from "@/server/evidence";
import { errorResponse, json } from "@/server/http";
import { requireProfileId } from "@/server/session";

const Body = z.object({ question: z.string().trim().max(2000).nullable().optional(), spokenLanguage: z.string().max(40).optional() });

/** POST { question?: string } → CompanionResponse (structured, safety-validated, with disclaimer). */
export async function POST(request: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await request.json());
  } catch {
    return json({ error: { code: "bad_request", message: "Send JSON like { \"question\": \"...\" } (max 2000 characters)." } }, 400);
  }
  try {
    const profileId = await requireProfileId();
    // The safety rules read English, so a question they can't read is never passed on.
    if (body.question && needsTranslation(body.question) && !mediaAvailability(getEnv()).ok) {
      return json({ error: { code: "language_unavailable", message: "This demo can only answer in English right now. If this is an emergency, call 112 in India or your local emergency number." } }, 422);
    }
    // Fixed safety answers cost nothing and are never limited.
    if (!emergencyKind(body.question ?? null) && !isMedicationQuestion(body.question ?? null)) checkAiLimit(request, getEnv());
    const spoken = body.spokenLanguage ? { language: body.spokenLanguage } : undefined;
    const res = await respondInAnyLanguage(profileId, body.question ?? null, { repo: await getRepository(), env: getEnv(), retriever: await getRetriever() }, spoken);
    return json(res);
  } catch (err) {
    return errorResponse(err, "ai.respond");
  }
}
