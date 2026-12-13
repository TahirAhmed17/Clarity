import { GeminiReportReader } from "@/server/ai/media";
import { getEnv } from "@/server/config/env";
import { getRepository } from "@/server/data";
import { errorResponse, HEALTH_DISCLAIMER, json, readUploadedFile } from "@/server/http";
import { holdForReview } from "@/server/ingestion/pending-report";
import { readBloodReport, saveBloodReport } from "@/server/ingestion/service";
import { checkAiLimit } from "@/server/rate-limit";
import { requireProfileId } from "@/server/session";

/**
 * POST multipart/form-data { file: <blood report PDF or photo> }
 * Digital PDFs are saved (201). Photos and scans return { review } (200) and are saved only after
 * POST /api/ingest/report/confirm.
 */
export async function POST(request: Request) {
  try {
    const env = getEnv();
    const maxBytes = env.MAX_REPORT_UPLOAD_MB * 1024 * 1024;
    const file = await readUploadedFile(request, maxBytes);
    const profileId = await requireProfileId();
    if (!/\.pdf$/i.test(file.name)) checkAiLimit(request, env);
    const repo = await getRepository();
    const read = await readBloodReport(profileId, file, { repo, maxBytes, ocr: new GeminiReportReader(env) });
    if (read.needsReview) return json({ review: holdForReview(profileId, read), disclaimer: HEALTH_DISCLAIMER });
    const result = await saveBloodReport(profileId, read, { repo });
    return json({ ...result, disclaimer: HEALTH_DISCLAIMER }, 201);
  } catch (err) {
    return errorResponse(err, "ingest.report");
  }
}
