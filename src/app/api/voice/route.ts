import { MAX_AUDIO_BYTES, mediaAvailability, transcribeVoice } from "@/server/ai/media";
import { getEnv } from "@/server/config/env";
import { errorResponse, json, readUploadedFile } from "@/server/http";
import { checkAiLimit } from "@/server/rate-limit";
import { requireProfileId } from "@/server/session";

/** POST multipart/form-data { file: <WAV recording> } → { text, language }. The recording is not stored. */
export async function POST(request: Request) {
  try {
    await requireProfileId();
    const env = getEnv();
    if (!mediaAvailability(env).ok) return json({ error: { code: "voice_unavailable", message: "Voice questions need the Gemini engine. You can type your question instead." } }, 503);
    checkAiLimit(request, env);
    const file = await readUploadedFile(request, MAX_AUDIO_BYTES);
    if (file.bytes.byteLength > MAX_AUDIO_BYTES) return json({ error: { code: "file_too_large", message: "That recording is too long. Keep it under a minute." } }, 413);
    if (Buffer.from(file.bytes.subarray(0, 4)).toString("latin1") !== "RIFF") return json({ error: { code: "unsupported_type", message: "That recording format isn't supported." } }, 415);
    const t = await transcribeVoice(env, { bytes: file.bytes, mimeType: "audio/wav" });
    if (!t.text.trim()) return json({ error: { code: "no_speech", message: "No speech was heard. Try again a little closer to the microphone." } }, 422);
    return json({ text: t.text.trim(), language: t.language });
  } catch (err) {
    return errorResponse(err, "voice");
  }
}
