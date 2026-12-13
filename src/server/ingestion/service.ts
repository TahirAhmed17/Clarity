import type { ExtractedPersonalDetails } from "@/lib/domain";
import type { Biomarker, HealthDocument } from "@/lib/domain";
import { rangeStatus } from "../biomarkers/range";
import type { HealthRepository } from "../data/repository";
import { log } from "../log";
import { parseAppleHealthXml, type AppleHealthParseResult } from "./apple-health/parse";
import { IngestionError } from "./errors";
import { MIN_TEXT_LAYER_CHARS, unavailableOcr, type OcrProvider } from "./ocr";
import { extractPdfLines, type PdfPageLines } from "./pdf/extract-lines";
import { parseLabReport, type ParsedLabReport } from "./pdf/parse-biomarkers";
import { imageType, sanitizeFilename, validateUpload, type UploadInput, type ValidatedUpload } from "./validation";

export interface ReportIngestionResult {
  document: HealthDocument;
  biomarkers: (Biomarker & { rangeStatus: ReturnType<typeof rangeStatus> })[];
  warnings: string[];
  unparsedLines: string[];
  personal: ExtractedPersonalDetails;
}

export interface WearableIngestionResult {
  document: HealthDocument;
  metricsStored: number;
  summary: AppleHealthParseResult["summary"];
  warnings: string[];
}

interface Deps {
  repo: HealthRepository;
  maxBytes: number;
  ocr?: OcrProvider;
}

/** A report that has been read but not saved. */
export interface ReadReport {
  upload: ValidatedUpload;
  parsed: ParsedLabReport;
  method: string;
  isSynthetic: boolean;
  /** Tests that were visible but not legible (photos and scans only). */
  unclear: string[];
  /** True when the values came from a photo or scan, so a person must check them before they are saved. */
  needsReview: boolean;
}

/** Validates and reads a report without saving it. */
export async function readBloodReport(profileId: string, file: UploadInput, deps: Deps): Promise<ReadReport> {
  const name = sanitizeFilename(file.name);
  const kind = /\.(jpe?g|png|webp)$/i.test(name) ? "blood_report_image" : "blood_report_pdf";
  const upload = validateUpload({ ...file, name }, kind, deps.maxBytes);

  const existing = await deps.repo.findDocumentByHash(profileId, upload.sha256);
  if (existing) {
    throw new IngestionError("duplicate_document", "You've already uploaded this exact report.", { documentId: existing.id });
  }

  const ocr = deps.ocr ?? unavailableOcr;
  let method = "text_layer";
  let pages: PdfPageLines[];

  if (kind === "blood_report_image") {
    if (!ocr.isAvailable()) {
      throw new IngestionError("photo_reading_unavailable", "Reading photos isn't turned on here. Please upload the digital PDF from your lab instead.");
    }
    pages = await ocr.recognise(upload.bytes, imageType(upload.bytes)!);
    method = `ocr:${ocr.id}`;
  } else {
    const extraction = await extractPdfLines(upload.bytes);
    pages = extraction.pages;
    if (extraction.totalChars < MIN_TEXT_LAYER_CHARS) {
      if (!ocr.isAvailable()) {
        throw new IngestionError(
          "pdf_no_text_layer",
          "This PDF looks like a scan or photo (it has no readable text). Reading scans isn't turned on here, so please upload the digital PDF from your lab if you have it.",
        );
      }
      pages = await ocr.recognise(upload.bytes, "application/pdf");
      method = `ocr:${ocr.id}`;
    }
  }

  const scanned = method !== "text_layer";
  const parsed = parseLabReport(pages);
  if (parsed.biomarkers.length === 0) {
    throw new IngestionError(
      "no_biomarkers_found",
      scanned
        ? "No lab results could be read from this image. Try again in good light, with the whole page flat and in focus."
        : "We could read this PDF but didn't recognise any lab results in it. The layout may not be supported yet.",
    );
  }
  // A transcription is never as certain as a text layer, so cap what it can claim.
  if (scanned) parsed.biomarkers = parsed.biomarkers.map((b) => ({ ...b, confidence: Math.min(b.confidence ?? 0, 0.6) }));

  return {
    upload,
    parsed,
    method,
    isSynthetic: /synthetic/i.test(pages.flatMap((p) => p.lines).slice(0, scanned ? 30 : 5).join(" ")),
    unclear: scanned ? (ocr.unclear ?? []) : [],
    needsReview: scanned,
  };
}

/** Saves a report that has been read (and, for photos and scans, confirmed by the person). */
export async function saveBloodReport(profileId: string, read: ReadReport, deps: Pick<Deps, "repo">): Promise<ReportIngestionResult> {
  const { upload, parsed } = read;
  const started = Date.now();
  const existing = await deps.repo.findDocumentByHash(profileId, upload.sha256);
  if (existing) throw new IngestionError("duplicate_document", "You've already uploaded this exact report.", { documentId: existing.id });

  const document = await deps.repo.createDocument(profileId, {
    kind: "blood_report_pdf",
    originalFilename: upload.name,
    mimeType: upload.kind === "blood_report_image" ? imageType(upload.bytes)! : "application/pdf",
    sizeBytes: upload.sizeBytes,
    sha256: upload.sha256,
    status: "processed",
    extractionMethod: read.method,
    collectedOn: parsed.collectedOn,
    errorMessage: null,
    isSynthetic: read.isSynthetic,
  });

  const stored = await deps.repo.addBiomarkers(
    profileId,
    parsed.biomarkers.map((b) => ({ ...b, documentId: document.id })),
  );

  log.info("ingest.report", { count: stored.length, durationMs: Date.now() - started, status: "processed" });

  return {
    document,
    biomarkers: stored.map((b) => ({ ...b, rangeStatus: rangeStatus(b.valueNumeric, b.refLow, b.refHigh) })),
    warnings: parsed.warnings,
    unparsedLines: parsed.unparsedLines,
    personal: parsed.personal,
  };
}

/** Reads and saves in one step (digital PDFs, whose text layer is exact). */
export async function ingestBloodReport(profileId: string, file: UploadInput, deps: Deps): Promise<ReportIngestionResult> {
  return saveBloodReport(profileId, await readBloodReport(profileId, file, deps), deps);
}

export async function ingestAppleHealthExport(profileId: string, file: UploadInput, deps: Deps): Promise<WearableIngestionResult> {
  const upload = validateUpload({ ...file, name: sanitizeFilename(file.name) }, "apple_health_xml", deps.maxBytes);
  const started = Date.now();
  const parsed = await parseAppleHealthXml(upload.bytes);

  const existing = await deps.repo.findDocumentByHash(profileId, upload.sha256);
  const document =
    existing ??
    (await deps.repo.createDocument(profileId, {
      kind: "apple_health_xml",
      originalFilename: upload.name,
      mimeType: "application/xml",
      sizeBytes: upload.sizeBytes,
      sha256: upload.sha256,
      status: "processed",
      extractionMethod: "xml_stream",
      collectedOn: parsed.summary.lastDay,
      errorMessage: null,
      isSynthetic: Buffer.from(upload.bytes.subarray(0, 400)).toString("utf8").includes("SYNTHETIC"),
    }));

  // Daily aggregates are upserted, so re-uploading the same or an overlapping export is safe.
  const metricsStored = await deps.repo.upsertWearableMetrics(
    profileId,
    parsed.metrics.map((m) => ({ ...m, documentId: document.id })),
  );

  log.info("ingest.apple_health", { count: metricsStored, durationMs: Date.now() - started });
  return { document, metricsStored, summary: parsed.summary, warnings: parsed.warnings };
}
