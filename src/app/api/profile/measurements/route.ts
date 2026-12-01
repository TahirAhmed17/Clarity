import { connection } from "next/server";
import { z } from "zod";
import { bmiFor } from "@/lib/bmi";
import type { PersonalMeasurements } from "@/lib/domain";
import { getRepository } from "@/server/data";
import { errorResponse, json } from "@/server/http";
import { mergeMeasurements } from "@/server/profile/measurements";
import { requireProfileId } from "@/server/session";

const UNIT = { ageYears: "years", heightCm: "cm", weightKg: "kg" } as const;
const BOUNDS = { ageYears: [0, 120], heightCm: [40, 250], weightKg: [2, 350] } as const;

const Entry = z.object({
  key: z.enum(["ageYears", "heightCm", "weightKg"]),
  value: z.number().finite(),
  source: z.enum(["report", "user"]),
  documentId: z.string().uuid().nullable().optional(),
  recordedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});
const Body = z.object({ entries: z.array(Entry).min(1).max(3) });

/** GET — the person's age, height and weight (with provenance) and the BMI calculated from them. */
export async function GET() {
  await connection();
  try {
    const repo = await getRepository();
    const id = await requireProfileId();
    const [measurements, profile] = await Promise.all([repo.getMeasurements(id), repo.getProfile(id)]);
    return json({ measurements, bmi: bmiFor(measurements, profile?.birthYear ?? null) });
  } catch (err) {
    return errorResponse(err, "profile.measurements.get");
  }
}

/** POST { entries: [{ key, value, source, documentId?, recordedOn? }] } — saves confirmed values. */
export async function POST(request: Request) {
  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return json({ error: { code: "bad_request", message: "Please check the details and try again." } }, 400);
  for (const e of parsed.data.entries) {
    const [lo, hi] = BOUNDS[e.key];
    if (e.value < lo || e.value > hi) {
      const label = { ageYears: "Age", heightCm: "Height", weightKg: "Weight" }[e.key];
      return json({ error: { code: "out_of_range", message: `${label} should be between ${lo} and ${hi} ${UNIT[e.key]}.` } }, 400);
    }
  }
  try {
    const repo = await getRepository();
    const id = await requireProfileId();
    const today = new Date().toISOString().slice(0, 10);
    const incoming: PersonalMeasurements = {};
    for (const e of parsed.data.entries) {
      incoming[e.key] = {
        value: e.value,
        unit: UNIT[e.key],
        source: e.source,
        documentId: e.source === "report" ? (e.documentId ?? null) : null,
        recordedOn: e.source === "report" ? (e.recordedOn ?? null) : today,
        confirmedAt: new Date().toISOString(),
      };
    }
    const { merged, kept } = mergeMeasurements(await repo.getMeasurements(id), incoming);
    await repo.setMeasurements(id, merged);
    const profile = await repo.getProfile(id);
    return json({ measurements: merged, kept, bmi: bmiFor(merged, profile?.birthYear ?? null) });
  } catch (err) {
    return errorResponse(err, "profile.measurements.save");
  }
}
