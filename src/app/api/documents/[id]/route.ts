import type { NextRequest } from "next/server";
import { z } from "zod";
import { getRepository } from "@/server/data";
import { errorResponse, json } from "@/server/http";
import { requireProfileId } from "@/server/session";

const CollectedOn = z.object({
  collectedOn: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Choose a date.")
    .refine((d) => !Number.isNaN(Date.parse(d)) && d >= "1900-01-01", "Choose a valid date.")
    .refine((d) => d <= new Date().toISOString().slice(0, 10), "The collection date can't be in the future."),
});

/** PATCH { collectedOn: "YYYY-MM-DD" } — the user confirms when the sample was collected. */
export async function PATCH(request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  const parsed = CollectedOn.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: parsed.error.issues[0]?.message ?? "Choose a valid date." } }, 400);
  try {
    const doc = await (await getRepository()).setDocumentCollectedOn(await requireProfileId(), id, parsed.data.collectedOn);
    if (!doc) return json({ error: { code: "not_found", message: "That file wasn't found." } }, 404);
    return json({ document: doc });
  } catch (err) {
    return errorResponse(err, "documents.collected_on");
  }
}

/** DELETE — removes one uploaded file and every result derived from it. */
export async function DELETE(_request: NextRequest, ctx: RouteContext<"/api/documents/[id]">) {
  const { id } = await ctx.params;
  try {
    const ok = await (await getRepository()).deleteDocument((await requireProfileId()), id);
    if (!ok) return json({ error: { code: "not_found", message: "That file wasn't found." } }, 404);
    return json({ deleted: true });
  } catch (err) {
    return errorResponse(err, "documents.delete");
  }
}
