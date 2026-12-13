import { z } from "zod";
import { getRepository } from "@/server/data";
import { errorResponse, HEALTH_DISCLAIMER, json } from "@/server/http";
import { confirmReview, discardReview } from "@/server/ingestion/pending-report";
import { requireProfileId } from "@/server/session";

const Body = z.object({ id: z.string().uuid(), action: z.enum(["save", "discard"]), keep: z.array(z.number().int().min(0).max(500)).max(500).optional() });

/** POST { id, action, keep? }: save (or discard) the results read from a photo or scan. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: "Send { id, action: 'save' | 'discard' }." } }, 400);
  try {
    const owner = await requireProfileId();
    if (parsed.data.action === "discard") {
      discardReview(owner, parsed.data.id);
      return json({ discarded: true });
    }
    const result = await confirmReview(owner, parsed.data.id, parsed.data.keep ?? null, await getRepository());
    return json({ ...result, disclaimer: HEALTH_DISCLAIMER }, 201);
  } catch (err) {
    return errorResponse(err, "ingest.report.confirm");
  }
}
