import { DEMO_PROFILE_ID } from "@/data/synthetic/dataset";
import { GeminiReportReader, MAX_AUDIO_BYTES, MAX_AUDIO_SECONDS, mediaAvailability, transcribeVoice } from "../ai/media";
import { emergencyKind } from "../ai/emergency";
import { isMedicationQuestion } from "../ai/medication-handoff";
import { needsTranslation, respondInAnyLanguage } from "../ai/language";
import type { ServerEnv } from "../config/env";
import type { HealthRepository } from "../data/repository";
import type { Retriever } from "../evidence/retriever";
import { IngestionError } from "../ingestion/errors";
import { confirmReview, discardReview, holdForReview } from "../ingestion/pending-report";
import { readBloodReport, saveBloodReport } from "../ingestion/service";
import { loadSnapshot } from "../insights/snapshot";
import { log } from "../log";
import { calculateClarityScore } from "../score/clarity-score";
import { buildDoctorSummary } from "../summary/doctor-summary";
import { doctorSummaryPdf } from "../summary/doctor-pdf";
import { todaysThree } from "../today/todays-three";
import { TelegramError, type Keyboard, type TelegramApi, type TgMessage, type TgUpdate } from "./api";
import * as fmt from "./format";
import { esc } from "./format";
import { announce, getSession, redeemLinkCode, resetSession, spend, type Session } from "./state";

/**
 * The Clarity companion on Telegram. It is a thin skin: questions go through the same respond()
 * pipeline as the website (emergency rule, medicine rule, rule-chosen next step, evidence, safety filter).
 * Demo mode only; each chat has its own synthetic data unless it was linked to the presenter's screen.
 */
export interface BotDeps {
  api: TelegramApi;
  env: ServerEnv;
  /** The demo store shown on the website, for chats linked with a one-time code. */
  sharedRepo: () => Promise<HealthRepository>;
  retriever: () => Promise<Retriever | null>;
}

export const COMMANDS = [
  { command: "today", description: "Today's steps, with the reason for each" },
  { command: "results", description: "What's outside the lab's range" },
  { command: "score", description: "The Clarity Score and what's in it" },
  { command: "doctor", description: "A one-page PDF for an appointment" },
  { command: "remind", description: "A daily message at a time you pick" },
  { command: "reset", description: "Delete what you added and start fresh" },
  { command: "help", description: "What I can do, and what I can't" },
];

const MENU: Keyboard = [
  [{ text: "Today's steps", callback_data: "c:today" }, { text: "Results", callback_data: "c:results" }],
  [{ text: "Clarity Score", callback_data: "c:score" }, { text: "Doctor PDF", callback_data: "c:doctor" }],
];
const TIMES = ["07:00", "08:00", "09:00", "13:00", "18:00", "21:00"];
const MAX_WAITING = 5;
const P = DEMO_PROFILE_ID;

const PRIVACY =
  "Please use sample reports only, not your own. Telegram bot chats aren't end-to-end encrypted, and photos, voice notes and questions are read by Google Gemini. What you add stays in memory on the demo server until you send /reset or it restarts.";

const repoFor = (s: Session, d: BotDeps): Promise<HealthRepository> => (s.repo ? Promise.resolve(s.repo) : d.sharedRepo());
const owner = (s: Session) => `telegram:${s.chatId}`;

/** Runs one update, in order within its chat. Never throws. */
export function handleUpdate(u: TgUpdate, d: BotDeps): Promise<void> {
  const chat = u.message?.chat ?? u.callback_query?.message?.chat;
  // Health data belongs in a private chat: groups and channels are ignored.
  if (!chat || chat.type !== "private") return Promise.resolve();
  const s = getSession(chat.id);
  // A possible emergency never waits behind a slow answer.
  if (emergencyKind(u.message?.text ?? null)) return run(u, s, d);
  if (s.waiting >= MAX_WAITING) {
    return u.callback_query ? d.api.answerCallback(u.callback_query.id, "One moment, still working on your last message.").then(noop, noop) : Promise.resolve();
  }
  s.waiting++;
  s.queue = s.queue.then(() => run(u, s, d)).finally(() => s.waiting--);
  return s.queue;
}

const noop = () => {};

async function run(u: TgUpdate, s: Session, d: BotDeps) {
  try {
    if (u.callback_query) await onButton(u.callback_query, s, d);
    else if (u.message) await onMessage(u.message, s, d);
  } catch (err) {
    log.warn("telegram.update_failed", { reason: err instanceof Error ? err.name : "unknown", code: err instanceof TelegramError ? String(err.status) : undefined });
    const text =
      err instanceof IngestionError
        ? esc(err.userMessage)
        : err instanceof TelegramError && err.method === "download"
          ? "I couldn't download that file. It may be too large: the limit is 10 MB."
          : "Something went wrong on my side. Please try again in a moment.";
    await d.api.sendMessage(s.chatId, text).catch(noop);
  }
}

/** Shows "typing" until the work finishes (Telegram clears it after five seconds). */
async function working<T>(s: Session, d: BotDeps, fn: () => Promise<T>): Promise<T> {
  const beat = () => void d.api.action(s.chatId, "typing").catch(noop);
  beat();
  const timer = setInterval(beat, 4500);
  try {
    return await fn();
  } finally {
    clearInterval(timer);
  }
}

async function onMessage(m: TgMessage, s: Session, d: BotDeps) {
  const voice = m.voice ?? m.audio;
  if (voice) return onVoice(voice, s, d);
  if (m.photo?.length || m.document) return onFile(m, s, d);
  const text = (m.text ?? "").trim();
  if (!text) return void (await d.api.sendMessage(s.chatId, "Send me a question, a voice note, or a photo or PDF of a lab report."));
  const command = text.match(/^\/(\w+)(?:@\w+)?(?:\s+([\s\S]*))?$/);
  if (command) return onCommand(command[1].toLowerCase(), command[2]?.trim() ?? "", s, d);
  return ask(text.slice(0, 2000), s, d);
}

async function onCommand(name: string, arg: string, s: Session, d: BotDeps): Promise<void> {
  const { api } = d;
  switch (name) {
    case "start": {
      if (arg) {
        if (redeemLinkCode(arg)) {
          Object.assign(s, { repo: null, followUps: [], question: null, reviewId: null });
          announce(s, "A phone is now linked to this screen", "/app");
          await api.sendMessage(
            s.chatId,
            fmt.fit(["<b>You're linked to the demo on screen.</b>", "Photos, reports and questions you send here appear in the web app too.", esc(PRIVACY), "/reset disconnects this phone."]),
            MENU,
          );
          return;
        }
        await api.sendMessage(s.chatId, "That link has already been used or has expired, so I've given you your own private demo instead.");
      }
      await api.sendMessage(
        s.chatId,
        fmt.fit([
          "<b>Hi, I'm Clarity.</b> I explain lab results in plain language and give one clear next step.",
          "You're looking at <b>Alex, a made-up person</b> with made-up results. This copy is yours alone, so try anything:",
          mediaAvailability(d.env).ok
            ? `• Ask <i>"Why am I tired in the afternoons?"</i>, in English, हिन्दी, தமிழ் or another language\n• Send a <b>voice note</b>\n• Send a <b>photo or PDF</b> of a sample lab report`
            : `• Ask <i>"Why am I tired in the afternoons?"</i>\n• Send a <b>PDF</b> of a sample lab report`,
          esc(PRIVACY),
          "I don't diagnose or suggest doses. <b>In an emergency in India, call 112.</b>",
        ]),
        MENU,
      );
      return;
    }
    case "help":
      await api.sendMessage(
        s.chatId,
        fmt.fit([
          "<b>What I can do</b>",
          COMMANDS.map((c) => `/${c.command}: ${esc(c.description)}`).join("\n"),
          "You can also just ask, talk, or send a photo or PDF of a sample lab report.",
          "<b>What I won't do</b>\nDiagnose, or tell you to start, stop or change a medicine, supplement or dose. Rules catch those questions and turn them into a question for your doctor.",
          esc(PRIVACY),
        ]),
        MENU,
      );
      return;
    case "today": {
      const repo = await repoFor(s, d);
      const t = todaysThree(await loadSnapshot(repo, P), await repo.getMeasurements(P));
      await api.sendMessage(
        s.chatId,
        fmt.today(t),
        t.actions.map((a, i) => [
          { text: `✓ Done ${i + 1}`, callback_data: `d:${a.id}`.slice(0, 64) },
          { text: `Skip ${i + 1}`, callback_data: `s:${a.id}`.slice(0, 64) },
        ]),
      );
      return;
    }
    case "results":
    case "score": {
      const snap = await loadSnapshot(await repoFor(s, d), P);
      const r = calculateClarityScore(snap, new Date().toISOString());
      await api.sendMessage(s.chatId, name === "score" ? fmt.score(r) : fmt.results(r), name === "results" && r.flagged.length ? [[{ text: "Doctor PDF", callback_data: "c:doctor" }]] : undefined);
      return;
    }
    case "doctor":
      return sendDoctorPdf(s, d, arg.slice(0, 300) || null);
    case "remind":
      await api.sendMessage(
        s.chatId,
        `${s.remindAt ? `Your daily message is set for <b>${s.remindAt}</b>. ` : ""}When should I send the day's steps? Times are in ${esc(d.env.TELEGRAM_TIME_ZONE.replace(/_/g, " "))}.`,
        [TIMES.slice(0, 3).map((t) => ({ text: t, callback_data: `r:${t}` })), TIMES.slice(3).map((t) => ({ text: t, callback_data: `r:${t}` })), [{ text: "Send one now", callback_data: "r:now" }, { text: "Turn off", callback_data: "r:off" }]],
      );
      return;
    case "reset": {
      const linked = !s.repo;
      if (s.reviewId) discardReview(owner(s), s.reviewId);
      resetSession(s);
      s.remindAt = null;
      await api.sendMessage(s.chatId, linked ? "This phone is disconnected from the screen. You now have your own private demo." : "Done. Everything you added is deleted and the sample data is back to the start. You can clear this chat in Telegram too.", MENU);
      return;
    }
    default:
      await api.sendMessage(s.chatId, "I don't know that command. Here's what I can do: /help");
  }
}

async function ask(question: string, s: Session, d: BotDeps, spoken?: { language: string }) {
  if (!spoken && needsTranslation(question) && !mediaAvailability(d.env).ok) {
    await d.api.sendMessage(s.chatId, "I can only answer in English in this demo. <b>In an emergency in India, call 112.</b>");
    return;
  }
  // Fixed safety answers are always available, whatever the limits say.
  const fixed = emergencyKind(question) !== null || isMedicationQuestion(question);
  if (!fixed && !spend(s)) {
    await d.api.sendMessage(s.chatId, "You've reached this demo's question limit for now. /today, /results, /score and /doctor still work. <b>In an emergency in India, call 112.</b>");
    return;
  }
  const res = await working(s, d, async () => respondInAnyLanguage(P, question, { repo: await repoFor(s, d), env: d.env, retriever: fixed ? null : await d.retriever() }, spoken));
  announce(s, "Your phone asked Clarity a question", "/app");
  s.turn++;
  s.language = res.translation?.language ?? "English";
  s.followUps = res.followUps.slice(0, 3);
  // The handoff link carries the English wording, which is what goes on the doctor's page.
  s.question = res.doctorHandoff ? new URLSearchParams(res.doctorHandoff.href.split("?")[1]).get("question") : null;
  const keyboard: Keyboard = res.doctorHandoff ? [[{ text: res.doctorHandoff.label, callback_data: "q:doctor" }]] : s.followUps.length ? [s.followUps.map((_, i) => ({ text: `Ask ${i + 1}`, callback_data: `f:${s.turn}:${i}` }))] : [];
  await d.api.sendMessage(s.chatId, fmt.answer(res), keyboard);
}

async function onVoice(v: NonNullable<TgMessage["voice"]>, s: Session, d: BotDeps) {
  if (!mediaAvailability(d.env).ok) return void (await d.api.sendMessage(s.chatId, "Voice notes aren't turned on in this demo. Please type your question."));
  if (v.duration > MAX_AUDIO_SECONDS) return void (await d.api.sendMessage(s.chatId, "That's a bit long. Please keep voice notes under a minute."));
  if (!spend(s)) return void (await d.api.sendMessage(s.chatId, "You've reached this demo's limit for now. Please try again in an hour."));
  const t = await working(s, d, async () => transcribeVoice(d.env, { bytes: await d.api.download(v.file_id, MAX_AUDIO_BYTES), mimeType: v.mime_type ?? "audio/ogg" }));
  const text = t.text.trim();
  if (!text) return void (await d.api.sendMessage(s.chatId, "I couldn't hear any speech in that. Please try again."));
  await d.api.sendMessage(s.chatId, `🎙 I heard${/^english$/i.test(t.language) ? "" : ` (${esc(t.language)}, translated)`}: <i>"${esc(text)}"</i>`);
  await ask(text, s, d, { language: t.language });
}

async function onFile(m: TgMessage, s: Session, d: BotDeps) {
  const maxBytes = d.env.MAX_REPORT_UPLOAD_MB * 1024 * 1024;
  const photo = m.photo?.at(-1);
  const name = photo ? "telegram-photo.jpg" : (m.document!.file_name ?? "report.pdf");
  const isPdf = /\.pdf$/i.test(name);
  if (!photo && !/\.(pdf|jpe?g|png|webp)$/i.test(name)) return void (await d.api.sendMessage(s.chatId, "I can read lab reports as a PDF or a photo (JPG, PNG or WebP)."));
  // A digital PDF is read by rules on our side; only photos and scans use the AI allowance.
  if (!isPdf && !spend(s)) return void (await d.api.sendMessage(s.chatId, "You've reached this demo's limit for now. Please try again in an hour."));

  const repo = await repoFor(s, d);
  const read = await working(s, d, async () => {
    const bytes = await d.api.download((photo ?? m.document!).file_id, maxBytes);
    return readBloodReport(P, { name, type: "", bytes }, { repo, maxBytes, ocr: new GeminiReportReader(d.env) });
  });
  if (!read.needsReview) {
    const result = await saveBloodReport(P, read, { repo });
    announce(s, `${result.biomarkers.length} results just arrived from your phone`, "/app/insights");
    await afterSave(fmt.saved(result), s, d);
    return;
  }
  if (s.reviewId) discardReview(owner(s), s.reviewId);
  const review = holdForReview(owner(s), read);
  s.reviewId = review.id;
  await d.api.sendMessage(s.chatId, fmt.review(review), [[{ text: "Save", callback_data: `v:save:${review.id}` }, { text: "Discard", callback_data: `v:no:${review.id}` }]]);
}

const afterSave = (html: string, s: Session, d: BotDeps) =>
  d.api.sendMessage(s.chatId, html, [[{ text: "Explain these results", callback_data: "c:explain" }], [{ text: "Today's steps", callback_data: "c:today" }, { text: "Doctor PDF", callback_data: "c:doctor" }]]);

async function sendDoctorPdf(s: Session, d: BotDeps, question: string | null) {
  await d.api.action(s.chatId, "upload_document").catch(noop);
  const summary = await buildDoctorSummary(await repoFor(s, d), P);
  const pdf = await doctorSummaryPdf(summary, question);
  await d.api.sendDocument(
    s.chatId,
    `clarity-summary-${summary.preparedOn}.pdf`,
    pdf,
    "application/pdf",
    question ? "Your question is at the top, above the relevant results. Read it through first: I haven't sent it to anyone else." : "One page for an appointment. Read it through first: I haven't sent it to anyone else. Add a question with <code>/doctor your question</code>",
  );
}

export async function sendReminder(s: Session, d: BotDeps) {
  await d.api.sendMessage(s.chatId, "⏰ Here's your day.");
  await onCommand("today", "", s, d);
}

async function onButton(q: NonNullable<TgUpdate["callback_query"]>, s: Session, d: BotDeps) {
  const [kind, ...rest] = (q.data ?? "").split(":");
  const value = rest.join(":");
  const ack = (text?: string) => d.api.answerCallback(q.id, text).catch(noop);
  const clear = (keyboard: Keyboard = []) => (q.message ? d.api.editKeyboard(s.chatId, q.message.message_id, keyboard).catch(noop) : Promise.resolve());

  if (kind === "c") {
    await ack();
    return value === "explain" ? ask("Give me an overview of my latest results", s, d) : onCommand(value, "", s, d);
  }
  if (kind === "f") {
    await ack();
    const text = Number(rest[0]) === s.turn ? s.followUps[Number(rest[1])] : undefined;
    if (!text) return void (await d.api.sendMessage(s.chatId, "That suggestion is from an older answer. Just type your question."));
    await d.api.sendMessage(s.chatId, `<i>${esc(text)}</i>`);
    return ask(text, s, d, { language: s.language });
  }
  if (kind === "q") {
    await ack();
    return sendDoctorPdf(s, d, s.question?.slice(0, 300) ?? null);
  }
  if (kind === "d" || kind === "s") {
    const repo = await repoFor(s, d);
    const action = todaysThree(await loadSnapshot(repo, P), await repo.getMeasurements(P)).actions.find((a) => a.id.startsWith(value));
    if (!action) return void (await ack("That step has already changed. Send /today for the latest."));
    const outcome = kind === "d" ? "completed" : "skipped";
    await repo.addActionHistory(P, { planId: null, actionId: action.id, actionTitle: action.title, category: action.category, outcome, note: "From Telegram" });
    announce(s, `Your phone marked a step as ${outcome === "completed" ? "done" : "skipped"}`, "/app/timeline");
    await ack(outcome === "completed" ? "Nice. Saved as done." : "Skipped. I'll take that into account.");
    await clear();
    await d.api.sendMessage(s.chatId, `${outcome === "completed" ? "✅ Done" : "Skipped"}: <b>${esc(action.title)}</b>`, [[{ text: "Show updated steps", callback_data: "c:today" }]]);
    return;
  }
  if (kind === "r") {
    if (value === "now") {
      await ack();
      return sendReminder(s, d);
    }
    const on = TIMES.includes(value);
    s.remindAt = on ? value : null;
    // A time already past today starts tomorrow.
    s.remindedOn = on && localTime(d.env.TELEGRAM_TIME_ZONE).time >= value ? localTime(d.env.TELEGRAM_TIME_ZONE).day : null;
    await ack(on ? `Set for ${value}` : "Turned off");
    await clear();
    await d.api.sendMessage(s.chatId, on ? `I'll send your steps every day at <b>${value}</b>, while this demo is running. /remind changes it.` : "Daily messages are off.");
    return;
  }
  if (kind === "v") {
    const [choice, id] = rest;
    if (!id || id !== s.reviewId) {
      await ack("That review has expired.");
      return clear().then(noop);
    }
    await ack();
    if (choice !== "save") {
      discardReview(owner(s), id);
      s.reviewId = null;
      await clear();
      await d.api.sendMessage(s.chatId, "Discarded. Nothing was saved.");
      return;
    }
    const result = await confirmReview(owner(s), id, null, await repoFor(s, d), P);
    s.reviewId = null;
    announce(s, `${result.biomarkers.length} results just arrived from your phone`, "/app/insights");
    await clear();
    await afterSave(fmt.saved(result), s, d);
    return;
  }
  await ack();
}

/** The current day and "HH:MM" in a time zone. */
export function localTime(timeZone: string, now = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(now).map((p) => [p.type, p.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}
