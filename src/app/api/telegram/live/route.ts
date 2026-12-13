import { json } from "@/server/http";
import { authMode } from "@/server/auth/mode";
import { botState } from "@/server/telegram/state";

/** POST → the last thing a linked phone changed, so the screen can update itself. Demo mode only; no health data. */
export async function POST() {
  if (authMode() !== "demo") return json({ error: { code: "not_available", message: "Not available." } }, 404);
  return json(botState().live);
}
