import { randomBytes } from "node:crypto";
import { SeedRepository } from "../data/seed-repository";

/**
 * In-memory state for the Telegram bot. Every chat gets its OWN copy of the synthetic demo data, so
 * visitors can't see each other's uploads. Nothing is written to disk and it all goes on restart.
 * Kept on globalThis because Next loads the poller and the pages as separate module instances.
 */
export interface Session {
  chatId: number;
  /** null = linked to the demo on the presenter's screen. */
  repo: SeedRepository | null;
  followUps: string[];
  /** Counts answers, so a button on an old message can't trigger a newer suggestion. */
  turn: number;
  /** The language of the last answer, so suggestion buttons keep to it. */
  language: string;
  question: string | null;
  reviewId: string | null;
  /** Local "HH:MM" for the daily message, and the last day it was sent. */
  remindAt: string | null;
  remindedOn: string | null;
  asked: number[];
  lastSeen: number;
  queue: Promise<void>;
  waiting: number;
}

export type BotStatus = { state: "off" | "connecting" | "online" | "error"; username: string | null; reason: string };

interface BotState {
  status: BotStatus;
  sessions: Map<number, Session>;
  links: Map<string, number>;
  started: boolean;
  /** The last change a linked phone made to the demo on screen. */
  live: { version: number; text: string; href: string };
  aiDay: string;
  aiCount: number;
}

const store = globalThis as typeof globalThis & { __clarityTelegram?: BotState };
export const botState = (): BotState =>
  (store.__clarityTelegram ??= { status: { state: "off", username: null, reason: "Not started" }, sessions: new Map(), links: new Map(), started: false, live: { version: 0, text: "", href: "/app" }, aiDay: "", aiCount: 0 });

export const MAX_SESSIONS = 300;
const LINK_TTL_MS = 10 * 60_000;
export const HOURLY_QUESTIONS = 30;
export const DAILY_AI_CALLS = 1000;

export function getSession(chatId: number): Session {
  const { sessions } = botState();
  let s = sessions.get(chatId);
  if (!s) {
    if (sessions.size >= MAX_SESSIONS) {
      const oldest = [...sessions.values()].sort((a, b) => a.lastSeen - b.lastSeen)[0];
      sessions.delete(oldest.chatId);
    }
    s = { chatId, repo: new SeedRepository(), followUps: [], turn: 0, language: "English", question: null, reviewId: null, remindAt: null, remindedOn: null, asked: [], lastSeen: Date.now(), queue: Promise.resolve(), waiting: 0 };
    sessions.set(chatId, s);
  }
  s.lastSeen = Date.now();
  return s;
}

/** Puts a chat back to its own fresh synthetic copy (and unlinks it from the screen). */
export function resetSession(s: Session) {
  Object.assign(s, { repo: new SeedRepository(), followUps: [], question: null, reviewId: null });
}

/** One AI or transcription call for this chat. False when a limit is reached. */
export function spend(s: Session, now = Date.now()): boolean {
  const state = botState();
  const day = new Date(now).toISOString().slice(0, 10);
  if (state.aiDay !== day) Object.assign(state, { aiDay: day, aiCount: 0 });
  s.asked = s.asked.filter((t) => now - t < 3_600_000);
  if (s.asked.length >= HOURLY_QUESTIONS || state.aiCount >= DAILY_AI_CALLS) return false;
  s.asked.push(now);
  state.aiCount++;
  return true;
}

/** A single-use code, valid for ten minutes, that links one chat to the demo on this screen. */
export function createLinkCode(now = Date.now()): string {
  const { links } = botState();
  for (const [c, exp] of links) if (exp < now) links.delete(c);
  while (links.size >= 50) links.delete(links.keys().next().value!);
  const code = randomBytes(16).toString("base64url");
  links.set(code, now + LINK_TTL_MS);
  return code;
}

export function redeemLinkCode(code: string, now = Date.now()): boolean {
  const { links } = botState();
  const exp = links.get(code);
  links.delete(code);
  return exp !== undefined && exp >= now;
}

/** Tells the web app that a linked phone changed the shared demo. Private chats never reach this. */
export function announce(s: Session, text: string, href: string) {
  if (s.repo) return;
  const state = botState();
  state.live = { version: state.live.version + 1, text, href };
}
