import { authMode } from "../auth/mode";
import { getEnv } from "../config/env";
import { getRepository } from "../data";
import { getRetriever } from "../evidence";
import { log } from "../log";
import { TelegramApi, TelegramError } from "./api";
import { COMMANDS, handleUpdate, localTime, sendReminder, type BotDeps } from "./bot";
import { botState, type BotStatus } from "./state";

/**
 * Long polling: the server asks Telegram for new messages, so no public address is needed and the bot
 * works from a laptop. Run one server per token; Telegram refuses a second poller (409).
 */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function startTelegramBot() {
  const state = botState();
  if (state.started) return;
  const env = getEnv();
  const set = (status: Partial<BotStatus>) => Object.assign(state.status, status);
  if (!env.TELEGRAM_BOT_TOKEN) return void set({ state: "off", reason: "TELEGRAM_BOT_TOKEN isn't set" });
  // Fail closed: a chat app must never be able to read a real database.
  if (authMode() !== "demo") return void set({ state: "off", reason: "The bot only runs in demo mode (DATA_MODE=seed)" });
  state.started = true;

  const api = new TelegramApi(env.TELEGRAM_BOT_TOKEN, env.TELEGRAM_API_BASE);
  const deps: BotDeps = { api, env, sharedRepo: getRepository, retriever: getRetriever };
  set({ state: "connecting", reason: "Connecting to Telegram" });
  void poll(api, deps, set);
  setInterval(() => void remind(deps), 20_000).unref();
}

async function poll(api: TelegramApi, deps: BotDeps, set: (s: Partial<BotStatus>) => void) {
  let offset = 0;
  let ready = false;
  let delay = 1000;
  for (;;) {
    try {
      if (!ready) {
        const me = await api.getMe();
        await api.deleteWebhook();
        await api.setMyCommands(COMMANDS);
        set({ state: "online", username: me.username, reason: "Connected" });
        log.info("telegram.online");
        ready = true;
      }
      const updates = await api.getUpdates(offset);
      set({ state: "online", reason: "Connected" });
      delay = 1000;
      for (const u of updates) {
        offset = u.update_id + 1;
        void handleUpdate(u, deps); // ordered per chat, parallel across chats
      }
    } catch (err) {
      const status = err instanceof TelegramError ? err.status : 0;
      const reason = status === 401 || status === 404 ? "Telegram rejected the bot token" : status === 409 ? "Another copy of this bot is already running" : "Can't reach Telegram right now";
      set({ state: "error", reason });
      log.warn("telegram.poll_failed", { code: String(status), reason });
      if (status === 401 || status === 404) return;
      await sleep(Math.max(delay, ((err as TelegramError).retryAfter ?? 0) * 1000));
      delay = Math.min(delay * 2, 30_000);
    }
  }
}

async function remind(deps: BotDeps) {
  const now = localTime(deps.env.TELEGRAM_TIME_ZONE);
  for (const s of botState().sessions.values()) {
    if (!s.remindAt || s.remindedOn === now.day || now.time < s.remindAt) continue;
    s.remindedOn = now.day;
    await sendReminder(s, deps).catch(() => log.warn("telegram.reminder_failed"));
  }
}
