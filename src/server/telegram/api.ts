/**
 * A small Telegram Bot API client. The token is part of every URL, so nothing here ever logs or throws
 * a URL: errors carry only the method name and Telegram's status code.
 */

export interface TgUser { id: number; is_bot: boolean; first_name: string }
export interface TgMessage {
  message_id: number;
  from?: TgUser;
  chat: { id: number; type: "private" | "group" | "supergroup" | "channel" };
  text?: string;
  caption?: string;
  voice?: { file_id: string; duration: number; mime_type?: string; file_size?: number };
  audio?: { file_id: string; duration: number; mime_type?: string; file_size?: number };
  photo?: { file_id: string; width: number; height: number; file_size?: number }[];
  document?: { file_id: string; file_name?: string; mime_type?: string; file_size?: number };
}
export interface TgUpdate {
  update_id: number;
  message?: TgMessage;
  callback_query?: { id: string; from: TgUser; data?: string; message?: TgMessage };
}
export interface Button { text: string; callback_data?: string; url?: string }
export type Keyboard = Button[][];

export class TelegramError extends Error {
  constructor(readonly method: string, readonly status: number, readonly retryAfter: number | null = null) {
    super(`Telegram ${method} failed (${status || "network"})`);
    this.name = "TelegramError";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class TelegramApi {
  constructor(private readonly token: string, private readonly base = "https://api.telegram.org") {}

  private async call<T>(method: string, body: Record<string, unknown> | FormData, timeoutMs = 20_000, retries = 1): Promise<T> {
    const form = body instanceof FormData;
    let res: Response;
    try {
      res = await fetch(`${this.base}/bot${this.token}/${method}`, {
        method: "POST",
        ...(form ? { body } : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new TelegramError(method, 0);
    }
    const json = (await res.json().catch(() => null)) as { ok: boolean; result?: T; parameters?: { retry_after?: number } } | null;
    if (json?.ok) return json.result as T;
    const wait = json?.parameters?.retry_after ?? null;
    if (res.status === 429 && wait !== null && wait <= 30 && retries > 0) {
      await sleep((wait + 0.5) * 1000);
      return this.call(method, body, timeoutMs, retries - 1);
    }
    throw new TelegramError(method, res.status, wait);
  }

  getMe = () => this.call<{ id: number; username: string }>("getMe", {});
  deleteWebhook = () => this.call<boolean>("deleteWebhook", {});
  getUpdates = (offset: number, timeoutS = 25) =>
    this.call<TgUpdate[]>("getUpdates", { offset, timeout: timeoutS, allowed_updates: ["message", "callback_query"] }, (timeoutS + 15) * 1000);
  setMyCommands = (commands: { command: string; description: string }[]) => this.call<boolean>("setMyCommands", { commands, scope: { type: "all_private_chats" } });

  sendMessage = (chatId: number, html: string, keyboard?: Keyboard) =>
    this.call<TgMessage>("sendMessage", {
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
      ...(keyboard?.length ? { reply_markup: { inline_keyboard: keyboard } } : {}),
    });
  editKeyboard = (chatId: number, messageId: number, keyboard: Keyboard) =>
    this.call<unknown>("editMessageReplyMarkup", { chat_id: chatId, message_id: messageId, reply_markup: { inline_keyboard: keyboard } });
  answerCallback = (id: string, text?: string) => this.call<boolean>("answerCallbackQuery", { callback_query_id: id, ...(text ? { text } : {}) });
  action = (chatId: number, action: "typing" | "upload_document") => this.call<boolean>("sendChatAction", { chat_id: chatId, action });

  sendDocument(chatId: number, name: string, bytes: Uint8Array, mime: string, caption: string) {
    const form = new FormData();
    form.set("chat_id", String(chatId));
    form.set("caption", caption);
    form.set("parse_mode", "HTML");
    form.set("document", new Blob([new Uint8Array(bytes)], { type: mime }), name);
    return this.call<TgMessage>("sendDocument", form, 60_000);
  }

  /** Downloads a file the person sent. Telegram limits bots to 20 MB; we stop at our own lower limit. */
  async download(fileId: string, maxBytes: number): Promise<Uint8Array> {
    const f = await this.call<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
    if (!f.file_path || (f.file_size ?? 0) > maxBytes) throw new TelegramError("download", 413);
    let res: Response;
    try {
      res = await fetch(`${this.base}/file/bot${this.token}/${f.file_path}`, { signal: AbortSignal.timeout(60_000) });
    } catch {
      throw new TelegramError("download", 0);
    }
    if (!res.ok) throw new TelegramError("download", res.status);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > maxBytes) throw new TelegramError("download", 413);
    return bytes;
  }
}
