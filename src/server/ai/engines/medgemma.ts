import { AIEngineError, extractJson, toAIEngineError } from "../errors";
import { buildUserPrompt, SYSTEM_INSTRUCTION } from "../prompt";
import { EngineOutputSchema, engineOutputJsonSchema, type CompanionRequest, type EngineOutput } from "../schemas";
import type { AIEngine } from "../types";

/**
 * EXPERIMENTAL engine: Google MedGemma 2, an open-weights health model you run yourself, through any
 * OpenAI-compatible server (Ollama, vLLM, llama.cpp). Same prompt, schema, evidence and safety layer as
 * the other engines. Google describes the model as a starting point for developers, not a clinical tool,
 * which is why it only explains here and never chooses the next move.
 */
export class MedGemmaEngine implements AIEngine {
  readonly id = "medgemma" as const;
  readonly label = "Google MedGemma 2 (experimental, self-hosted)";
  readonly experimental = true;

  constructor(
    private readonly baseUrl: string | undefined,
    private readonly model: string | undefined,
    private readonly apiKey?: string,
  ) {}

  availability() {
    if (!this.baseUrl) return { ok: false, reason: "MEDGEMMA_BASE_URL is not set" };
    if (!this.model) return { ok: false, reason: "MEDGEMMA_MODEL is not set" };
    return { ok: true, reason: `Configured model ${this.model}` };
  }

  async generate(req: CompanionRequest, opts: { signal: AbortSignal }): Promise<EngineOutput> {
    const a = this.availability();
    if (!a.ok) throw new AIEngineError("unavailable", this.id, a.reason);
    let body: { choices?: { message?: { content?: string } }[] };
    try {
      const res = await fetch(`${this.baseUrl!.replace(/\/$/, "")}/chat/completions`, {
        method: "POST",
        signal: opts.signal,
        headers: { "Content-Type": "application/json", ...(this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}) },
        body: JSON.stringify({
          model: this.model,
          temperature: 0.2,
          response_format: { type: "json_schema", json_schema: { name: "clarity_answer", schema: engineOutputJsonSchema } },
          messages: [
            { role: "system", content: SYSTEM_INSTRUCTION },
            { role: "user", content: buildUserPrompt(req) },
          ],
        }),
      });
      if (!res.ok) throw Object.assign(new Error(`HTTP ${res.status}`), { status: res.status });
      body = await res.json();
    } catch (err) {
      throw toAIEngineError(this.id, err);
    }
    const parsed = EngineOutputSchema.safeParse(extractJson(this.id, body.choices?.[0]?.message?.content));
    if (!parsed.success) throw new AIEngineError("invalid_output", this.id, "MedGemma output did not match the response schema.");
    return parsed.data;
  }
}
