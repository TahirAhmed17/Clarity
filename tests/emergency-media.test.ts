import { describe, expect, it, vi } from "vitest";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { emergencyKind } from "@/server/ai/emergency";
import { modelList, withModels } from "@/server/ai/engines/gemini";
import { MedGemmaEngine } from "@/server/ai/engines/medgemma";
import { MockEngine } from "@/server/ai/engines/mock";
import { mediaAvailability, transcriptToLines } from "@/server/ai/media";
import { needsTranslation, respondInAnyLanguage, translationIsUnsafe } from "@/server/ai/language";
import { respond } from "@/server/ai/service";
import { checkAiLimit, PER_CLIENT, PER_SERVER, RateLimitedError } from "@/server/rate-limit";
import { parseEnv } from "@/server/config/env";
import { SeedRepository } from "@/server/data/seed-repository";
import { confirmReview, holdForReview } from "@/server/ingestion/pending-report";
import { readBloodReport } from "@/server/ingestion/service";
import { parseLabReport } from "@/server/ingestion/pdf/parse-biomarkers";
import type { OcrProvider } from "@/server/ingestion/ocr";

const env = parseEnv({ NODE_ENV: "test", DATA_MODE: "seed", AI_ENGINE: "mock" });

describe("emergency rule", () => {
  it.each(["I have chest pain", "my chest feels really tight", "pain in my chest and left arm", "I can't breathe", "I think I'm having a stroke", "my speech is slurred, slurring my words", "I'm coughing up blood", "he collapsed", "I took too many tablets", "my throat is swelling"])("urgent: %s", (q) =>
    expect(emergencyKind(q)).toBe("urgent"),
  );
  it.each(["I want to die", "thinking about suicide", "I keep hurting myself"])("self-harm: %s", (q) => expect(emergencyKind(q)).toBe("self_harm"));
  it.each(["How can I prevent a stroke?", "What does my cholesterol mean for my heart?", "Why am I tired in the afternoons?", "My legs hurt after running", "breathing exercises for sleep", null])("normal: %s", (q) =>
    expect(emergencyKind(q)).toBeNull(),
  );

  it("answers without calling an engine", async () => {
    const engine = new MockEngine();
    const spy = vi.spyOn(engine, "generate");
    const res = await respond(DEMO_PROFILE_ID, "I have crushing chest pain", { repo: new SeedRepository(), env, engineOverride: engine });
    expect(spy).not.toHaveBeenCalled();
    expect(res.engine).toBe("safety-rules");
    expect(res.nextMove.detail).toContain("112");
  });
});

describe("photo reading", () => {
  const photo = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  const reader = (lines: string[], unclear: string[] = []): OcrProvider => ({ id: "fake", isAvailable: () => true, unclear, recognise: async () => [{ pageNumber: 1, lines }] });

  it("is off unless Gemini is selected, so the offline demo sends nothing out", async () => {
    expect(mediaAvailability(env).ok).toBe(false);
    expect(mediaAvailability(parseEnv({ AI_ENGINE: "gemini", GEMINI_API_KEY: "k", GEMINI_MODEL: "m" })).ok).toBe(true);
    await expect(readBloodReport(DEMO_PROFILE_ID, { name: "a.jpg", type: "image/jpeg", bytes: photo() }, { repo: new SeedRepository(), maxBytes: 1e6 })).rejects.toMatchObject({ code: "photo_reading_unavailable" });
  });

  it("checks the real file type, not the name", async () => {
    await expect(readBloodReport(DEMO_PROFILE_ID, { name: "a.jpg", type: "image/jpeg", bytes: new TextEncoder().encode("<html>hello") }, { repo: new SeedRepository(), maxBytes: 1e6, ocr: reader([]) })).rejects.toMatchObject({ code: "content_mismatch" });
  });

  it("leaves unclear rows out and never fills a missing range", () => {
    const row = { test: "Ferritin", result: "13", unit: "ug/L", range: "", flag: "", legible: true };
    const { lines, unclear } = transcriptToLines({ isLabReport: true, headerLines: ["Collected: 2026-10-14"], rows: [row, { ...row, test: "ALT", result: "3?", legible: false }] });
    expect(unclear).toEqual(["ALT"]);
    const parsed = parseLabReport([{ pageNumber: 1, lines }]);
    expect(parsed.biomarkers).toHaveLength(1);
    expect(parsed.biomarkers[0]).toMatchObject({ valueText: "13", refLow: null, refHigh: null });
  });

  it("saves nothing until confirmed, then only the kept rows, once, for the right owner", async () => {
    const repo = new SeedRepository();
    const before = (await repo.listBiomarkers(DEMO_PROFILE_ID)).length;
    const read = await readBloodReport(DEMO_PROFILE_ID, { name: "a.jpg", type: "image/jpeg", bytes: photo() }, { repo, maxBytes: 1e6, ocr: reader(["Collected: 2026-10-14", "Ferritin\t13\tug/L\t15 - 150\tL", "ALT\t38\tU/L\t7 - 35\tH"]) });
    expect(read.needsReview).toBe(true);
    expect(read.parsed.biomarkers.every((b) => (b.confidence ?? 1) <= 0.6)).toBe(true);
    const review = holdForReview(DEMO_PROFILE_ID, read);
    expect((await repo.listBiomarkers(DEMO_PROFILE_ID)).length).toBe(before);
    await expect(confirmReview("someone-else", review.id, null, repo)).rejects.toMatchObject({ code: "review_expired" });
    const saved = await confirmReview(DEMO_PROFILE_ID, review.id, [1], repo);
    expect(saved.biomarkers.map((b) => b.nameAsReported)).toEqual(["ALT"]);
    expect(saved.document).toMatchObject({ mimeType: "image/jpeg", extractionMethod: "ocr:fake" });
    await expect(confirmReview(DEMO_PROFILE_ID, review.id, null, repo)).rejects.toMatchObject({ code: "review_expired" });
  });
});

describe("engines", () => {
  it("moves to the next model when one is busy or over its limit, rests it, and never retries a bad request", async () => {
    const signal = new AbortController().signal;
    const fail = (status: number) => Object.assign(new Error("x"), { status });
    const models = modelList("t-a", " t-b, t-a ,,t-c");
    expect(models).toEqual(["t-a", "t-b", "t-c"]);
    const tried: string[] = [];
    const call = async (m: string) => {
      tried.push(m);
      if (m === "t-a") throw fail(429);
      if (m === "t-b") throw fail(503);
      return m;
    };
    let now = 1_000_000;
    expect(await withModels(models, signal, call, () => now)).toBe("t-c");
    expect(await withModels(models, signal, call, () => now)).toBe("t-c");
    expect(tried).toEqual(["t-a", "t-b", "t-c", "t-c"]);
    now += 6_000;
    await withModels(models, signal, call, () => now);
    expect(tried.slice(4)).toEqual(["t-b", "t-c"]);
    const bad = vi.fn().mockRejectedValue(fail(400));
    await expect(withModels(["t-d", "t-e"], signal, bad)).rejects.toThrow();
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("MedGemma goes through the same safety layer and rule-chosen next step", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({ choices: [{ message: { content: JSON.stringify({ noticed: [], whyItMatters: "You have anaemia. Take 65 mg daily.", nextMove: { title: "Do something else", detail: "x", category: "other" }, supportingActions: [], evidence: [{ evidenceId: "made-up", claim: "x" }], limitations: ["l"], followUps: [], flagForProfessional: false }) } }] }),
    );
    const res = await respond(DEMO_PROFILE_ID, "What do my results mean?", { repo: new SeedRepository(), env, engineOverride: new MedGemmaEngine("http://127.0.0.1:11434/v1/", "medgemma2:e4b") });
    expect(fetchMock.mock.calls[0][0]).toBe("http://127.0.0.1:11434/v1/chat/completions");
    fetchMock.mockRestore();
    expect(res.engine).toBe("medgemma");
    expect(res.whyItMatters).not.toMatch(/65 mg|You have anaemia/);
    expect(res.evidence).toEqual([]);
    expect(res.nextMove.title).not.toBe("Do something else");
    expect(new MedGemmaEngine(undefined, undefined).availability().ok).toBe(false);
  });
});

describe("other languages", () => {
  it.each(["मुझे कितना विटामिन डी लेना चाहिए?", "எனக்கு நெஞ்சு வலி", "mujhe seene mein dard hai", "enakku nenju valikuthu", "ఐరన్ ఎంత తీసుకోవాలి"])("translates before the safety rules: %s", (q) => expect(needsTranslation(q)).toBe(true));
  it.each(["Why am I tired in the afternoons?", "What is 5 µg/L or Ω?", "main lab results", "café au lait and iron", "Is my LDL OK?"])("leaves English alone: %s", (q) => expect(needsTranslation(q)).toBe(false));

  it("rejects translations that reassure falsely or name a deficiency", () => {
    for (const bad of ["यह कोई बीमारी नहीं है, लेकिन डॉक्टर से मिलें", "Yeh koi bimari nahi hai", "இது ஒரு நோய் அல்ல", "विटामिन डी की कमी", "vitamin D ki kami"]) expect(translationIsUnsafe(bad), bad).toBe(true);
    for (const ok of ["यह कोई निदान (diagnosis) नहीं है", "விட்டமின் D அளவு குறைவாக உள்ளது, இது நோயறிதல் (diagnosis) அல்ல", "Yeh koi diagnosis nahi hai", "विटामिन डी का स्तर कम है"]) expect(translationIsUnsafe(ok), ok).toBe(false);
  });

  it("never passes on a question it can't translate", async () => {
    const repo = new SeedRepository();
    const before = (await repo.listMessages(DEMO_PROFILE_ID)).length;
    await expect(respondInAnyLanguage(DEMO_PROFILE_ID, "मुझे कितना विटामिन डी लेना चाहिए?", { repo, env })).rejects.toMatchObject({ code: "unavailable" });
    expect((await repo.listMessages(DEMO_PROFILE_ID)).length).toBe(before);
  });
});

describe("website AI limits", () => {
  const from = (ip: string) => new Request("http://x", { headers: { "x-forwarded-for": ip } });
  it("limits one visitor, then the whole server, and never the offline engine", () => {
    const gemini = { AI_ENGINE: "gemini" as const };
    for (let i = 0; i < PER_CLIENT; i++) checkAiLimit(from("1.1.1.1"), gemini, 1000);
    expect(() => checkAiLimit(from("1.1.1.1"), gemini, 1000)).toThrow(RateLimitedError);
    expect(() => checkAiLimit(from("1.1.1.1"), gemini, 62_000)).not.toThrow();
    for (let i = 0; i < PER_SERVER - 1; i++) checkAiLimit(from(`2.2.2.${i}`), gemini, 62_000);
    expect(() => checkAiLimit(from("3.3.3.3"), gemini, 62_000)).toThrow(RateLimitedError);
    expect(() => checkAiLimit(from("3.3.3.3"), { AI_ENGINE: "mock" }, 62_000)).not.toThrow();
  });
});
