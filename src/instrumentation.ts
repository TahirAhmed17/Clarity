/** Runs once when the server starts. The Telegram bot stays off unless a token is set and the app is in demo mode. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.NEXT_PHASE === "phase-production-build") return;
  const { startTelegramBot } = await import("./server/telegram/poller");
  startTelegramBot();
}
