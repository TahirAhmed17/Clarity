import { connection } from "next/server";
import { authMode } from "@/server/auth/mode";
import { botState } from "@/server/telegram/state";
import { LiveUpdates } from "./live-updates";

/** Turns on live updates only when the Telegram bot is running for the demo. */
export async function PhoneLink() {
  await connection();
  if (authMode() !== "demo" || !botState().status.username) return null;
  return <LiveUpdates initialVersion={botState().live.version} />;
}
