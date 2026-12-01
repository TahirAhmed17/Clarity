import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { NewBiomarker } from "@/lib/domain";
import { DrizzleRepository } from "@/server/data/drizzle-repository";
import { createMigratedPglite } from "@/server/db/pglite";
import { calculateClarityScore } from "@/server/score/clarity-score";

/**
 * A report whose collection date couldn't be read safely gives undated results, which the Clarity
 * Score leaves out. The user adds the date in Profile; every result from that report is then dated.
 * Synthetic values only.
 */
let pg: Awaited<ReturnType<typeof createMigratedPglite>>;
let repo: DrizzleRepository;
const TODAY = new Date().toISOString().slice(0, 10);

const marker = (documentId: string, code: string, value: number, low: number, high: number): NewBiomarker => ({
  documentId,
  code,
  nameAsReported: code,
  valueNumeric: value,
  valueText: String(value),
  unitAsReported: "U/L",
  refLow: low,
  refHigh: high,
  refText: `${low} - ${high}`,
  flagAsReported: null,
  observedOn: null,
  source: "extracted",
  confidence: 1,
  pageNumber: 1,
  correction: null,
});

async function newUserWithUndatedReport(tag: string) {
  const profile = await repo.findOrCreateProfileForAuthUser({ authUserId: crypto.randomUUID(), email: `${tag}@example.test`, name: tag });
  const doc = await repo.createDocument(profile.id, {
    kind: "blood_report_pdf",
    originalFilename: `${tag}.pdf`,
    mimeType: "application/pdf",
    sizeBytes: 1000,
    sha256: tag.padEnd(64, "0"),
    status: "processed",
    extractionMethod: "text_layer",
    collectedOn: null,
    errorMessage: null,
    isSynthetic: true,
  });
  await repo.addBiomarkers(profile.id, [marker(doc.id, "HGB", 140, 120, 160), marker(doc.id, "ALT", 20, 7, 35), marker(doc.id, "TSH", 2, 0.4, 4), marker(doc.id, "LDL", 2.5, 0, 3), marker(doc.id, "HBA1C", 36, 20, 41), marker(doc.id, "VITD25OH", 80, 50, 175), marker(doc.id, "HSCRP", 1, 0, 3)]);
  return { profile, doc };
}

beforeAll(async () => {
  pg = await createMigratedPglite();
  repo = new DrizzleRepository(pg.db);
});
afterAll(async () => pg.client.close());

describe("collection date for a report without one", () => {
  it("undated results are left out of the score, and the reason says so", async () => {
    const { profile } = await newUserWithUndatedReport("undated");
    const score = calculateClarityScore({ biomarkers: await repo.listBiomarkers(profile.id), wearables: [], history: [] }, TODAY);
    expect(score.status).toBe("insufficient_data");
    expect(score.coverage.excludedInputs.join(" ")).toContain("7 lab results without a collection date");
  });

  it("adding the date dates every result from that report, and the score uses them", async () => {
    const { profile, doc } = await newUserWithUndatedReport("dated");
    const saved = await repo.setDocumentCollectedOn(profile.id, doc.id, TODAY);
    expect(saved?.collectedOn).toBe(TODAY);
    const markers = await repo.listBiomarkers(profile.id);
    expect(markers.every((b) => b.observedOn === TODAY)).toBe(true);
    const score = calculateClarityScore({ biomarkers: markers, wearables: [], history: [] }, TODAY);
    expect(score.status).not.toBe("insufficient_data");
    expect(score.score).not.toBeNull();
  });

  it("another user can't set the date on someone else's report", async () => {
    const owner = await newUserWithUndatedReport("owner");
    const other = await repo.findOrCreateProfileForAuthUser({ authUserId: crypto.randomUUID(), email: "other@example.test", name: "Other" });
    expect(await repo.setDocumentCollectedOn(other.id, owner.doc.id, TODAY)).toBeNull();
    expect((await repo.listDocuments(owner.profile.id))[0].collectedOn).toBeNull();
    expect((await repo.listBiomarkers(owner.profile.id)).every((b) => b.observedOn === null)).toBe(true);
  });
});
