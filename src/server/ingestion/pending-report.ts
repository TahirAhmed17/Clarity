import { randomUUID } from "node:crypto";
import { rangeStatus } from "../biomarkers/range";
import type { HealthRepository } from "../data/repository";
import { IngestionError } from "./errors";
import { saveBloodReport, type ReadReport } from "./service";

/**
 * Reports read from a photo or scan, waiting for the person to check them. Held in memory for a short
 * time and scoped to one profile; nothing here is written to the data store until it is confirmed.
 */
const TTL_MS = 15 * 60_000;
const MAX_PENDING = 200;

type Pending = { owner: string; read: ReadReport; expires: number };
const store = globalThis as typeof globalThis & { __clarityPendingReports?: Map<string, Pending> };
const pending = (): Map<string, Pending> => (store.__clarityPendingReports ??= new Map<string, Pending>());

function sweep(now = Date.now()) {
  for (const [id, p] of pending()) if (p.expires < now) pending().delete(id);
  while (pending().size >= MAX_PENDING) pending().delete(pending().keys().next().value!);
}

export interface ReportReview {
  id: string;
  collectedOn: string | null;
  rows: { index: number; name: string; value: string; unit: string | null; range: string | null; status: ReturnType<typeof rangeStatus> }[];
  unclear: string[];
  warnings: string[];
}

export function holdForReview(owner: string, read: ReadReport): ReportReview {
  sweep();
  const id = randomUUID();
  pending().set(id, { owner, read, expires: Date.now() + TTL_MS });
  return {
    id,
    collectedOn: read.parsed.collectedOn,
    rows: read.parsed.biomarkers.map((b, index) => ({
      index,
      name: b.nameAsReported,
      value: b.valueText,
      unit: b.unitAsReported,
      range: b.refText,
      status: rangeStatus(b.valueNumeric, b.refLow, b.refHigh),
    })),
    unclear: read.unclear,
    warnings: read.parsed.warnings,
  };
}

/** Saves the rows the person kept. The owner must be whoever uploaded the photo (a profile, or one Telegram chat). */
export async function confirmReview(owner: string, id: string, keep: number[] | null, repo: HealthRepository, profileId = owner) {
  sweep();
  const p = pending().get(id);
  if (!p || p.owner !== owner) throw new IngestionError("review_expired", "That review has expired. Please add the photo again.");
  const rows = keep ? p.read.parsed.biomarkers.filter((_, i) => keep.includes(i)) : p.read.parsed.biomarkers;
  if (rows.length === 0) throw new IngestionError("no_biomarkers_found", "Keep at least one result, or discard the photo.");
  pending().delete(id);
  return saveBloodReport(profileId, { ...p.read, parsed: { ...p.read.parsed, biomarkers: rows } }, { repo });
}

export function discardReview(owner: string, id: string) {
  if (pending().get(id)?.owner === owner) pending().delete(id);
}
