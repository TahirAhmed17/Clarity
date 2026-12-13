import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import { AIEngineError, extractJson, toAIEngineError } from "../errors";
import { buildUserPrompt, SYSTEM_INSTRUCTION } from "../prompt";
import { EngineOutputSchema, engineOutputJsonSchema, type CompanionRequest, type EngineOutput } from "../schemas";
import type { AIEngine } from "../types";

/** Models that recently refused a request, and when to try them again. Limits are counted per model. */
const restingUntil = new Map<string, number>();
const REST_MS = { limited: 20_000, busy: 5_000 };

/**
 * Tries each model in turn. A model that is over its limit (429) or busy (5xx) is skipped for a few
 * seconds, so a burst of visitors moves to the next model instead of failing. Other errors stop at once.
 */
export async function withModels<T>(models: string[], signal: AbortSignal, call: (model: string) => Promise<T>, now = Date.now): Promise<T> {
  const rested = models.filter((m) => (restingUntil.get(m) ?? 0) <= now());
  const order = [...rested, ...models.filter((m) => !rested.includes(m))];
  let last: unknown;
  for (const model of order) {
    try {
      return await call(model);
    } catch (err) {
      last = err;
      const status = (err as { status?: number })?.status;
      if (signal.aborted || !status || (status !== 429 && status < 500)) throw err;
      restingUntil.set(model, now() + (status === 429 ? REST_MS.limited : REST_MS.busy));
    }
  }
  throw last;
}

/** The answer model and its backups, in order. */
export const modelList = (model: string | undefined, fallbacks: string | undefined) =>
  [...new Set([model, ...(fallbacks ?? "").split(",")].map((m) => m?.trim()).filter((m): m is string => !!m))];

/**
 * Primary engine: Google Gemini via the official @google/genai SDK,
 * using constrained JSON output (responseJsonSchema) + zod validation.
 * Status: verified against the live API; see docs/benchmarks and docs/VOICE_PHOTO_TELEGRAM.md for timings.
 */
export class GeminiEngine implements AIEngine {
  readonly id = "gemini" as const;
  readonly label = "Google Gemini";
  readonly experimental = false;

  constructor(
    private readonly apiKey: string | undefined,
    private readonly model: string | undefined,
    private readonly thinkingLevel?: "minimal" | "low" | "medium" | "high",
    private readonly fallbackModels?: string,
  ) {}

  availability() {
    if (!this.apiKey) return { ok: false, reason: "GEMINI_API_KEY is not set" };
    if (!this.model) return { ok: false, reason: "GEMINI_MODEL is not set" };
    return { ok: true, reason: `Configured model ${this.model}` };
  }

  async generate(req: CompanionRequest, opts: { signal: AbortSignal }): Promise<EngineOutput> {
    const a = this.availability();
    if (!a.ok) throw new AIEngineError("unavailable", this.id, a.reason);
    const client = new GoogleGenAI({ apiKey: this.apiKey });
    let text: string | undefined;
    try {
      const res = await withModels(modelList(this.model, this.fallbackModels), opts.signal, (model) => client.models.generateContent({
        model,
        contents: [{ role: "user", parts: [{ text: buildUserPrompt(req) }] }],
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          temperature: 0.3,
          responseMimeType: "application/json",
          responseJsonSchema: engineOutputJsonSchema,
          abortSignal: opts.signal,
          ...(this.thinkingLevel && model === this.model ? { thinkingConfig: { thinkingLevel: ThinkingLevel[this.thinkingLevel.toUpperCase() as keyof typeof ThinkingLevel] } } : {}),
        },
      }));
      text = res.text;
    } catch (err) {
      throw toAIEngineError(this.id, err);
    }
    const parsed = EngineOutputSchema.safeParse(extractJson(this.id, text));
    if (!parsed.success) throw new AIEngineError("invalid_output", this.id, "Gemini output did not match the response schema.");
    return parsed.data;
  }
}
