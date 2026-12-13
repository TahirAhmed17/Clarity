import { createServer, type Server } from "node:http";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PDFDocument } from "pdf-lib";
import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { respond } from "@/server/ai/service";
import { parseEnv } from "@/server/config/env";
import { SeedRepository } from "@/server/data/seed-repository";
import { holdForReview } from "@/server/ingestion/pending-report";
import { readBloodReport } from "@/server/ingestion/service";
import { buildDoctorSummary } from "@/server/summary/doctor-summary";
import { doctorSummaryPdf } from "@/server/summary/doctor-pdf";
import { TelegramApi, TelegramError, type TgUpdate } from "@/server/telegram/api";
import { handleUpdate, localTime, type BotDeps } from "@/server/telegram/bot";
import { answer, esc, fit } from "@/server/telegram/format";
import { botState, createLinkCode, getSession, HOURLY_QUESTIONS, redeemLinkCode, spend } from "@/server/telegram/state";

/** A fake Telegram over real HTTP: records what the bot sends and serves the files people "send". */
type Call = { method: string; body: string; json: Record<string, unknown> | null };
const TOKEN = "123456:test-token-that-is-long-enough";
const PDF = readFileSync("samples/synthetic-blood-report.pdf");
let server: Server;
let calls: Call[] = [];
let deps: BotDeps;
let shared: SeedRepository;
let update = 0;

beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url!.startsWith("/file/")) return void res.end(PDF);
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const method = req.url!.split("/").pop()!;
      const body = Buffer.concat(chunks).toString("latin1");
      let json = null;
      try {
        json = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      } catch {}
      calls.push({ method, body, json });
      const fail = method === "deleteWebhook";
      res.statusCode = fail ? 401 : 200;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(fail ? { ok: false } : { ok: true, result: method === "getFile" ? { file_path: "documents/r.pdf", file_size: PDF.length } : { message_id: 1 } }));
    });
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  shared = new SeedRepository();
  deps = { api: new TelegramApi(TOKEN, base), env: parseEnv({ NODE_ENV: "test", DATA_MODE: "seed", AI_ENGINE: "mock" }), sharedRepo: async () => shared, retriever: async () => null };
});
afterAll(() => void server.close());
beforeEach(() => {
  calls = [];
  botState().sessions.clear();
});

const msg = (chat: number, extra: object, type = "private") => ({ update_id: ++update, message: { message_id: update, chat: { id: chat, type }, ...extra } }) as TgUpdate;
const tap = (chat: number, data: string) => ({ update_id: ++update, callback_query: { id: "q", from: { id: chat, is_bot: false, first_name: "x" }, data, message: { message_id: 1, chat: { id: chat, type: "private" } } } }) as TgUpdate;
const say = (chat: number, text: string) => handleUpdate(msg(chat, { text }), deps);
const sent = () => calls.filter((c) => c.method === "sendMessage").map((c) => String(c.json!.text));
const buttons = () => (calls.filter((c) => c.method === "sendMessage").at(-1)!.json!.reply_markup as { inline_keyboard: { text: string; callback_data: string }[][] }).inline_keyboard.flat();

describe("telegram companion", () => {
  it("welcomes people with the synthetic, privacy and emergency notices", async () => {
    await say(1, "/start");
    expect(sent()[0]).toMatch(/made-up person/);
    expect(sent()[0]).toMatch(/sample reports only/);
    expect(sent()[0]).toMatch(/112/);
  });

  it("answers with the same rule-chosen next step as the website, within Telegram's limits", async () => {
    await say(1, "Why am I tired in the afternoons?");
    const text = sent()[0];
    expect(text.length).toBeLessThanOrEqual(4096);
    expect(text).toMatch(/General wellness information, not medical advice/);
    expect((text.match(/<b>/g) ?? []).length).toBe((text.match(/<\/b>/g) ?? []).length);
    for (const b of buttons()) expect(Buffer.byteLength(b.callback_data)).toBeLessThanOrEqual(64);
  });

  it("turns dose questions into a doctor PDF and never uses the AI allowance", async () => {
    await say(2, "How many IU of vitamin D should I take?");
    expect(buttons().map((b) => b.text)).toEqual(["Prepare a question for my doctor"]);
    expect(getSession(2).asked).toHaveLength(0);
    await handleUpdate(tap(2, "q:doctor"), deps);
    const doc = calls.find((c) => c.method === "sendDocument")!;
    expect(doc.body).toContain("%PDF-");
    expect(doc.body).toContain("Your question is at the top");
  });

  it("answers emergencies immediately, even behind a queue and past the limits", async () => {
    const s = getSession(3);
    s.waiting = 99;
    s.queue = new Promise(() => {});
    await say(3, "I have crushing chest pain");
    expect(sent()[0]).toMatch(/Get emergency help now[\s\S]*112/);
  });

  it("gives every chat its own data", async () => {
    await handleUpdate(msg(10, { document: { file_id: "f", file_name: "report.pdf" } }), deps);
    expect(sent().at(-1)).toMatch(/Saved 21 results/);
    const count = async (chat: number) => (await getSession(chat).repo!.listDocuments(DEMO_PROFILE_ID)).length;
    expect(await count(10)).toBe((await count(11)) + 1);
    expect((await shared.listDocuments(DEMO_PROFILE_ID)).length).toBe(await count(11));
    await say(10, "/reset");
    expect(await count(10)).toBe(await count(11));
  });

  it("links one chat to the screen with a single-use, expiring code", async () => {
    const code = createLinkCode();
    expect(code).toMatch(/^[\w-]{1,64}$/);
    await say(20, `/start ${code}`);
    expect(getSession(20).repo).toBeNull();
    await say(21, `/start ${code}`);
    expect(getSession(21).repo).not.toBeNull();
    expect(redeemLinkCode(createLinkCode(0), 11 * 60_000)).toBe(false);
  });

  it("tells the screen about a linked phone, and never about private chats", async () => {
    const v = botState().live.version;
    await say(25, "Give me an overview of my results");
    await handleUpdate(msg(25, { document: { file_id: "f", file_name: "report.pdf" } }), deps);
    expect(botState().live.version).toBe(v);
    await say(26, `/start ${createLinkCode()}`);
    await handleUpdate(msg(26, { document: { file_id: "f", file_name: "report.pdf" } }), deps);
    expect(botState().live).toMatchObject({ version: v + 2, text: "21 results just arrived from your phone", href: "/app/insights" });
  });

  it("keeps the disclaimer on a long bilingual answer", async () => {
    const res = await respond(DEMO_PROFILE_ID, "Give me an overview of my results", { repo: new SeedRepository(), env: deps.env });
    const long = "स".repeat(900);
    const text = answer({ ...res, whyItMatters: "x".repeat(900), translation: { language: "Hindi", title: "t", detail: long, whyItMatters: long, disclaimer: "d", followUps: [] } });
    expect(text.length).toBeLessThanOrEqual(4096);
    expect(text.endsWith(`<i>${res.disclaimer}</i>`)).toBe(true);
  });

  it("won't guess at a language it can't read, but still gives the emergency number", async () => {
    await say(27, "मेरे सीने में दर्द है");
    expect(sent()[0]).toMatch(/only answer in English[\s\S]*112/);
  });

  it("saves photo results only after Save, and only for the chat that sent them", async () => {
    const s = getSession(30);
    const read = await readBloodReport(DEMO_PROFILE_ID, { name: "a.pdf", type: "", bytes: new Uint8Array(PDF) }, { repo: s.repo!, maxBytes: 1e7 });
    const before = (await s.repo!.listBiomarkers(DEMO_PROFILE_ID)).length;
    const review = holdForReview("telegram:30", { ...read, needsReview: true });
    s.reviewId = review.id;
    await handleUpdate(tap(31, `v:save:${review.id}`), deps);
    expect((await getSession(31).repo!.listBiomarkers(DEMO_PROFILE_ID)).length).toBe(before);
    expect((await s.repo!.listBiomarkers(DEMO_PROFILE_ID)).length).toBe(before);
    await handleUpdate(tap(30, `v:save:${review.id}`), deps);
    expect((await s.repo!.listBiomarkers(DEMO_PROFILE_ID)).length).toBe(before + 21);
  });

  it("records done steps and ignores buttons from older answers", async () => {
    await say(40, "/today");
    await handleUpdate(tap(40, buttons()[0].callback_data), deps);
    expect((await getSession(40).repo!.listActionHistory(DEMO_PROFILE_ID)).some((h) => h.outcome === "completed" && h.note === "From Telegram")).toBe(true);
    await say(40, "Give me an overview of my results");
    const old = buttons().find((b) => b.callback_data.startsWith("f:"))!.callback_data;
    await say(40, "How has my cholesterol changed?");
    await handleUpdate(tap(40, old), deps);
    expect(sent().at(-1)).toMatch(/older answer/);
  });

  it("ignores groups and sets reminders", async () => {
    await handleUpdate(msg(-5, { text: "/results" }, "group"), deps);
    expect(calls).toHaveLength(0);
    await handleUpdate(tap(50, "r:08:00"), deps);
    expect(getSession(50).remindAt).toBe("08:00");
    expect(localTime("Asia/Kolkata", new Date("2026-12-13T20:00:00Z"))).toEqual({ day: "2026-12-14", time: "01:30" });
  });

  it("limits questions per hour", () => {
    const s = getSession(60);
    for (let i = 0; i < HOURLY_QUESTIONS; i++) expect(spend(s, 1000)).toBe(true);
    expect(spend(s, 1000)).toBe(false);
    expect(spend(s, 1000 + 3_600_000)).toBe(true);
  });

  it("never puts the token in an error", async () => {
    const err = await deps.api.deleteWebhook().catch((e) => e);
    expect(err).toBeInstanceOf(TelegramError);
    expect(`${err} ${err.stack} ${JSON.stringify(err)}`).not.toContain(TOKEN);
  });

  it("escapes data and never cuts a tag", () => {
    expect(esc("<b>&")).toBe("&lt;b&gt;&amp;");
    expect(fit(["<b>a</b>", `<i>${"x".repeat(50)}</i>`], 30)).toBe("<b>a</b>");
  });
});

describe("doctor PDF", () => {
  it("stays on one page and survives characters the font lacks", async () => {
    const s = await buildDoctorSummary(new SeedRepository(), DEMO_PROFILE_ID);
    const many = { ...s, flagged: Array.from({ length: 60 }, (_, i) => ({ ...s.flagged[0], name: `Test ${i} ≤ 😀 मरीज` })) };
    const pdf = await PDFDocument.load(await doctorSummaryPdf(many, "Should I worry? 😀 “ठीक”"));
    expect(pdf.getPageCount()).toBe(1);
  });
});
