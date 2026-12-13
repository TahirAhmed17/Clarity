import { z } from "zod";

/**
 * Centralised, validated server configuration.
 * Every secret comes from environment variables; nothing is hard-coded.
 * Missing optional values degrade gracefully (seed data, mock AI) rather than crash.
 */
const emptyToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),

  /** auto: try DATABASE_URL, fall back to bundled seed data. database: require DB. seed: never touch DB. */
  DATA_MODE: z.preprocess(emptyToUndefined, z.enum(["auto", "database", "seed"]).default("auto")),
  DATABASE_URL: optionalString,
  DATABASE_CONNECT_TIMEOUT_MS: z.coerce.number().int().positive().default(3000),

  /** Which AI engine to use. mock works offline with no key. */
  AI_ENGINE: z.preprocess(emptyToUndefined, z.enum(["mock", "gemini", "medgemma", "lingsante"]).default("mock")),
  /** When the configured engine is unavailable, fall back to mock instead of failing. */
  AI_FALLBACK_TO_MOCK: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).default("true")),
  AI_TIMEOUT_MS: z.coerce.number().int().positive().default(30000),

  GEMINI_API_KEY: optionalString,
  /** Must be a model id currently offered by Google. Verify before use. */
  GEMINI_MODEL: optionalString,
  /** Comma-separated backups, tried in order when GEMINI_MODEL is busy or over its rate limit. */
  GEMINI_FALLBACK_MODELS: optionalString,
  /** Model for photo and voice transcription. Defaults to GEMINI_MODEL. */
  GEMINI_MEDIA_MODEL: optionalString,
  /** Optional thinking level (minimal | low | medium | high) for models that support it. Lower is faster. */
  GEMINI_THINKING_LEVEL: z.preprocess(emptyToUndefined, z.enum(["minimal", "low", "medium", "high"]).optional()),

  /**
   * Google MedGemma 2 through an OpenAI-compatible server you run (Ollama, vLLM, llama.cpp).
   * For Ollama: MEDGEMMA_BASE_URL=http://127.0.0.1:11434/v1 and MEDGEMMA_MODEL=medgemma2:e4b
   */
  MEDGEMMA_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  MEDGEMMA_MODEL: optionalString,
  MEDGEMMA_API_KEY: optionalString,

  /**
   * Telegram bot token from @BotFather. The bot only runs in demo mode (DATA_MODE=seed): every chat gets
   * its own in-memory copy of the synthetic data, and the bot can never read the database.
   */
  TELEGRAM_BOT_TOKEN: z.preprocess(emptyToUndefined, z.string().regex(/^\d+:[\w-]{20,}$/).optional()),
  /** Overridden only by automated tests, to talk to a local fake instead of Telegram. */
  TELEGRAM_API_BASE: z.preprocess(emptyToUndefined, z.string().url().default("https://api.telegram.org")),
  /** Time zone for daily reminders. */
  TELEGRAM_TIME_ZONE: z.preprocess(emptyToUndefined, z.string().default("Asia/Kolkata")),

  OPENROUTER_API_KEY: optionalString,
  /** OpenRouter slug for InclusionAI LingSante. Not verified by this project; set explicitly. */
  LINGSANTE_MODEL_ID: optionalString,
  OPENROUTER_BASE_URL: z.preprocess(emptyToUndefined, z.string().url().default("https://openrouter.ai/api/v1")),

  /**
   * Allows "Reset demo" when connected to a DATABASE. Off by default: in database mode a reset
   * deletes every health record on the demo profile (including anything uploaded to it).
   * Seed mode can always reset (it only touches in-memory synthetic data).
   */
  DEMO_RESET_ALLOWED: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false")),

  /**
   * Phase 1 — real-user authentication (Supabase Auth). Server-only: Clarity performs every auth call on
   * the server, so these never need a NEXT_PUBLIC_ prefix and session cookies stay HTTP-only.
   * Set both to enable real accounts; leave unset for the offline demo.
   */
  SUPABASE_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  SUPABASE_ANON_KEY: optionalString,
  /** The public origin of this app, used to build auth redirect URLs (never taken from request headers). */
  APP_URL: z.preprocess(emptyToUndefined, z.string().url().default("http://localhost:3000")),
  /** Show "Continue with Google" only once the Google provider is configured in Supabase. */
  GOOGLE_AUTH_ENABLED: z.preprocess(emptyToUndefined, z.enum(["true", "false"]).default("false")),

  MAX_REPORT_UPLOAD_MB: z.coerce.number().positive().max(50).default(10),
  MAX_WEARABLE_UPLOAD_MB: z.coerce.number().positive().max(200).default(50),
});

export type ServerEnv = z.infer<typeof EnvSchema>;

let cached: ServerEnv | undefined;

export function parseEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = EnvSchema.safeParse(source);
  if (!result.success) {
    // Report variable names only, never values (they may be secrets).
    const names = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Invalid environment configuration: ${names}`);
  }
  return result.data;
}

export function getEnv(): ServerEnv {
  if (!cached) cached = parseEnv(process.env);
  return cached;
}

/** Test helper. */
export function resetEnvCache() {
  cached = undefined;
}
