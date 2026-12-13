"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { toWav } from "@/lib/wav";

const MAX_MS = 45_000;

/** Tap to talk, tap to stop. The words heard become an ordinary question; the recording isn't kept. */
export function VoiceButton({ disabled, onText, onState, onError }: { disabled: boolean; onText: (text: string, language: string) => void; onState: (s: "recording" | "reading" | "idle") => void; onError: (message: string) => void }) {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "reading">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const cancelled = useRef(false);

  const move = (s: typeof state) => {
    setState(s);
    onState(s === "starting" ? "idle" : s);
  };

  useEffect(() => {
    cancelled.current = false;
    return () => {
      // Leaving the page turns the microphone off and throws the recording away.
      cancelled.current = true;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  async function start() {
    move("starting");
    let stream: MediaStream;
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error("unsupported");
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (e) {
      move("idle");
      onError(e instanceof Error && e.name === "NotAllowedError" ? "The microphone is blocked. Allow it in your browser's site settings, or type your question." : "No microphone is available here. You can type your question instead.");
      return;
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_MS);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      stream.getTracks().forEach((t) => t.stop());
      if (cancelled.current) return;
      move("reading");
      try {
        const fd = new FormData();
        fd.append("file", await toWav(new Blob(chunks, { type: rec.mimeType })), "question.wav");
        const r = await fetch("/api/voice", { method: "POST", body: fd });
        const body = await r.json().catch(() => null);
        if (cancelled.current) return;
        if (!r.ok || !body?.text) throw new Error(body?.error?.message ?? "Couldn't hear that. Please try again.");
        move("idle");
        onText(body.text, body.language ?? "English");
      } catch (e) {
        if (cancelled.current) return;
        move("idle");
        onError(e instanceof Error && e.message ? e.message : "Couldn't hear that. Please try again.");
      }
    };
    if (cancelled.current) return void stream.getTracks().forEach((t) => t.stop());
    recorder.current = rec;
    rec.start();
    move("recording");
  }

  const recording = state === "recording";
  return (
    <button
      type="button"
      disabled={(disabled && !recording) || state === "starting" || state === "reading"}
      aria-pressed={recording}
      onClick={() => (recording ? recorder.current?.stop() : void start())}
      className={cn("inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors disabled:opacity-50", recording ? "bg-coral-ink text-white" : "bg-mint-soft text-teal-ink hover:bg-mint")}
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4.5" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
        {recording ? <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /> : <path d="M12 3.5a2.8 2.8 0 0 0-2.8 2.8v5a2.8 2.8 0 0 0 5.6 0v-5A2.8 2.8 0 0 0 12 3.5zM6 11.5a6 6 0 0 0 12 0M12 17.5v3" />}
      </svg>
      {recording ? "Stop and ask" : state === "reading" ? "Listening back…" : "Speak"}
    </button>
  );
}

/** Reads an answer aloud with the device's own voice; nothing is sent anywhere. */
export function ListenButton({ text }: { text: string }) {
  const [speaking, setSpeaking] = useState(false);
  const [supported, setSupported] = useState(false);
  const mine = useRef(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- only known in the browser
  useEffect(() => setSupported("speechSynthesis" in window), []);
  useEffect(() => () => void (mine.current && window.speechSynthesis.cancel()), []);
  if (!supported) return null;

  function toggle() {
    const synth = window.speechSynthesis;
    synth.cancel();
    if (speaking) return setSpeaking(false);
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-GB";
    u.rate = 0.98;
    u.onend = u.onerror = () => {
      mine.current = false;
      setSpeaking(false);
    };
    mine.current = true;
    setSpeaking(true);
    synth.speak(u);
  }
  return (
    <button type="button" aria-pressed={speaking} onClick={toggle} className="text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4 hover:decoration-teal-ink">
      {speaking ? "Stop reading" : "Read aloud"}
    </button>
  );
}
