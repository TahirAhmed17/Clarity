"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/lib/domain";
import { cn } from "@/lib/cn";
import type { CompanionResponse } from "@/server/ai/schemas";

/**
 * WhatsApp-STYLE interface mock. Not connected to WhatsApp: it is a different skin on the same
 * companion — it posts to /api/ai/respond and shows the same stored thread as Home.
 */

type Bubble =
  | { id: string; from: "user"; text: string; at: string }
  | { id: string; from: "clarity"; res: CompanionResponse; at: string }
  | { id: string; from: "system"; text: string; tone: "info" | "error"; at: string };

const STARTERS = ["Give me an overview of my results", "Why am I tired in the afternoons?", "How has my cholesterol changed?"];
export const MOCK_LABEL = "WhatsApp-style UI mock — not connected to WhatsApp.";

function fromHistory(messages: ChatMessage[]): Bubble[] {
  return messages.flatMap((m): Bubble[] => {
    if (m.role === "user") return [{ id: m.id, from: "user", text: m.content, at: m.createdAt }];
    const res = m.structured as CompanionResponse | null;
    return res && res.nextMove && Array.isArray(res.followUps) ? [{ id: m.id, from: "clarity", res, at: m.createdAt }] : [];
  });
}

function engineLabel(engine: string) {
  return engine === "mock" ? "Offline mock answer" : `Answered by ${engine}`;
}

function ClarityBubble({ res }: { res: CompanionResponse }) {
  return (
    <div className="space-y-2">
      {res.engineNotice && <p className="text-xs italic text-ink-faint">{res.engineNotice}</p>}
      <p>
        <span className="font-semibold">Your next move: </span>
        {res.nextMove.title}
      </p>
      <p className="text-ink-soft">{res.nextMove.detail}</p>
      {res.noticed.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-ink-soft">
          {res.noticed.slice(0, 2).map((n) => (
            <li key={n.title}>{n.title}</li>
          ))}
        </ul>
      )}
      {res.nextMoveReasons[0] && <p className="text-xs text-ink-faint">Why: {res.nextMoveReasons[0]}</p>}
      <p className="border-t border-line pt-1.5 text-[11px] leading-snug text-ink-faint">
        {engineLabel(res.engine)}. {res.disclaimer}
      </p>
    </div>
  );
}

export function WhatsAppChat({ initialMessages, name, synthetic }: { initialMessages: ChatMessage[]; name: string; synthetic: boolean }) {
  const [bubbles, setBubbles] = useState<Bubble[]>(() => fromHistory(initialMessages));
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [mounted, setMounted] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);

  // Times are shown in the viewer's time zone, so they're rendered only in the browser (no hydration mismatch).
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [bubbles, busy]);

  const lastClarity = [...bubbles].reverse().find((b): b is Extract<Bubble, { from: "clarity" }> => b.from === "clarity");
  const chips = lastClarity?.res.followUps.length ? lastClarity.res.followUps : STARTERS;

  async function send(q: string) {
    const question = q.trim();
    if (!question || busy) return;
    const now = new Date().toISOString();
    setBubbles((b) => [...b, { id: crypto.randomUUID(), from: "user", text: question, at: now }]);
    setText("");
    setBusy(true);
    try {
      const r = await fetch("/api/ai/respond", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ question }) });
      const body = await r.json().catch(() => null);
      if (!r.ok || !body) throw new Error(body?.error?.message ?? "Clarity couldn't answer just now. Try again in a moment.");
      setBubbles((b) => [...b, { id: crypto.randomUUID(), from: "clarity", res: body as CompanionResponse, at: new Date().toISOString() }]);
    } catch (e) {
      setBubbles((b) => [...b, { id: crypto.randomUUID(), from: "system", tone: "error", text: e instanceof Error ? e.message : "Something went wrong.", at: new Date().toISOString() }]);
    } finally {
      setBusy(false);
    }
  }

  const time = (iso: string) => (mounted ? new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "");

  return (
    <div className="mx-auto w-full max-w-sm">
      <p role="note" className="mb-3 rounded-full bg-coral-soft px-4 py-2 text-center text-xs font-semibold text-coral-ink">
        {MOCK_LABEL}
      </p>
      <div className="overflow-hidden rounded-[2.5rem] bg-ink p-2.5 shadow-[var(--shadow-soft)]">
        <div className="flex h-[min(680px,calc(100dvh-15rem))] min-h-[460px] flex-col overflow-hidden rounded-[2rem] bg-mist-soft">
          <header className="flex items-center gap-3 bg-teal-ink px-4 pt-4 pb-3 text-white">
            <span aria-hidden="true" className="size-9 shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,var(--color-lime),var(--color-teal)_55%,var(--color-cobalt))]" />
            <div className="min-w-0">
              <p className="font-semibold leading-tight">Clarity</p>
              <p className="truncate text-xs text-white/80">{busy ? "typing…" : synthetic ? "Synthetic demo profile" : "Your health companion"}</p>
            </div>
          </header>

          <div ref={scroller} className="flex-1 space-y-2 overflow-y-auto px-3 py-4 text-sm" role="log" aria-live="polite" aria-label="Conversation">
            <p className="mx-auto w-fit rounded-lg bg-white/80 px-3 py-1 text-center text-[11px] text-ink-faint">Messages here stay in Clarity. Nothing is sent to WhatsApp.</p>
            {bubbles.length === 0 && (
              <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-white px-3 py-2 text-ink shadow-sm">
                Hi {name}. Ask me about a result, a symptom or your plan, and I&apos;ll reply with one clear next move.
                <span className="mt-1 block text-[11px] text-ink-faint">Welcome message (built in, not an AI answer)</span>
              </div>
            )}
            {bubbles.map((b) =>
              b.from === "system" ? (
                <p key={b.id} role="alert" className={cn("mx-auto max-w-[90%] rounded-lg px-3 py-1.5 text-center text-xs", b.tone === "error" ? "bg-coral-soft text-coral-ink" : "bg-white text-ink-soft")}>
                  {b.text}
                </p>
              ) : (
                <div
                  key={b.id}
                  className={cn(
                    "max-w-[85%] rounded-2xl px-3 py-2 shadow-sm",
                    b.from === "user" ? "ml-auto rounded-tr-sm bg-mint text-ink" : "rounded-tl-sm bg-white text-ink",
                  )}
                  data-from={b.from}
                >
                  {b.from === "user" ? <p className="whitespace-pre-wrap">{b.text}</p> : <ClarityBubble res={b.res} />}
                  <span className="mt-0.5 block text-right text-[10px] text-ink-faint">{time(b.at)}</span>
                </div>
              ),
            )}
            {busy && (
              <div className="w-fit rounded-2xl rounded-tl-sm bg-white px-3 py-2.5 shadow-sm" aria-label="Clarity is typing">
                <span className="flex gap-1" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <span key={i} className="size-1.5 animate-pulse rounded-full bg-ink-faint" style={{ animationDelay: `${i * 150}ms` }} />
                  ))}
                </span>
              </div>
            )}
          </div>

          <div className="flex gap-1.5 overflow-x-auto px-3 pb-2 [scrollbar-width:none]" aria-label="Suggested follow-ups">
            {chips.map((c) => (
              <button
                key={c}
                type="button"
                disabled={busy}
                onClick={() => void send(c)}
                className="shrink-0 rounded-full bg-white px-3 py-1.5 text-xs font-medium text-teal-ink ring-1 ring-line hover:bg-mint-soft disabled:opacity-50"
              >
                {c}
              </button>
            ))}
          </div>

          <form
            className="flex items-end gap-2 bg-white/70 px-3 pt-2 pb-4"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <label htmlFor="wa-message" className="sr-only">
              Message Clarity
            </label>
            <textarea
              id="wa-message"
              rows={1}
              maxLength={2000}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void send(text);
                }
              }}
              placeholder="Message"
              className="max-h-28 min-h-10 flex-1 resize-none rounded-3xl bg-white px-4 py-2.5 text-sm ring-1 ring-line outline-none focus:ring-teal-ink"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              aria-label="Send"
              className="grid size-10 shrink-0 place-items-center rounded-full bg-teal-ink text-white disabled:opacity-50"
            >
              <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden="true">
                <path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z" />
              </svg>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
