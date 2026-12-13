import QRCode from "qrcode";
import { errorResponse, json } from "@/server/http";
import { authMode } from "@/server/auth/mode";
import { requireProfileId } from "@/server/session";
import { botState, createLinkCode } from "@/server/telegram/state";

/** POST → { url, qr }: a one-time link (ten minutes) that connects one phone to the demo on this screen. */
export async function POST() {
  try {
    await requireProfileId();
    const { status } = botState();
    if (authMode() !== "demo" || !status.username) return json({ error: { code: "bot_offline", message: "The Telegram bot isn't running on this server." } }, 503);
    const url = `https://t.me/${status.username}?start=${createLinkCode()}`;
    return json({ url, qr: await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" }) });
  } catch (err) {
    return errorResponse(err, "telegram.link");
  }
}
