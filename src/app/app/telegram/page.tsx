import type { Metadata } from "next";
import QRCode from "qrcode";
import { Suspense } from "react";
import { TelegramLink } from "@/components/features/telegram-link";
import { Badge, EmptyState, PageHeader } from "@/components/ui/primitives";
import { mediaAvailability } from "@/server/ai/media";
import { loadPageData } from "@/server/session";
import { botState } from "@/server/telegram/state";

export const metadata: Metadata = { title: "Telegram" };

async function TelegramContent() {
  const { env } = await loadPageData();
  const { status } = botState();
  if (!status.username) {
    return (
      <EmptyState title="The Telegram bot isn't running">
        {status.reason}. Create a bot with @BotFather in Telegram, put its token in <code>.env.local</code> as <code>TELEGRAM_BOT_TOKEN</code>, then start the demo with <code>npm run demo</code>.
      </EmptyState>
    );
  }
  const url = `https://t.me/${status.username}`;
  const qr = await QRCode.toString(url, { type: "svg", margin: 0, errorCorrectionLevel: "M" });
  const media = mediaAvailability(env).ok;
  return (
    <div className="grid gap-10 lg:grid-cols-[1fr_1fr]">
      <section className="tide self-start rounded-[2rem] p-6 sm:p-10">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={status.state === "online" ? "teal" : "coral"}>{status.state === "online" ? "Online" : status.reason}</Badge>
          <Badge>Synthetic data only</Badge>
        </div>
        <h2 className="mt-4 font-display text-3xl leading-tight text-ink">Scan to try Clarity on your own phone</h2>
        <p className="mt-2 max-w-md text-ink-soft">Everyone who scans gets a private copy of the sample data. Nobody sees what anyone else sends.</p>
        <div className="mt-6 size-60 rounded-3xl bg-white p-5 [&_svg]:size-full" role="img" aria-label={`QR code for the Telegram bot ${status.username}`} dangerouslySetInnerHTML={{ __html: qr }} />
        <a href={url} target="_blank" rel="noreferrer" className="mt-3 inline-block font-semibold text-teal-ink underline underline-offset-4">
          t.me/{status.username}
        </a>
      </section>
      <div className="space-y-8">
        <section>
          <h2 className="font-display text-2xl text-ink">Things to try</h2>
          <ul className="hairline mt-2 text-ink-soft">
            <li className="py-2.5">Ask &ldquo;Why am I tired in the afternoons?&rdquo;</li>
            {media && <li className="py-2.5">Ask it in Hindi or Tamil, typed or as a voice note</li>}
            <li className="py-2.5">Send a {media ? "photo or PDF" : "PDF"} of a sample lab report</li>
            <li className="py-2.5">Ask &ldquo;How much vitamin D should I take?&rdquo; and see it become a question for the doctor, as a PDF</li>
            <li className="py-2.5">Send /remind to get the day&apos;s steps at a set time</li>
          </ul>
        </section>
        <section>
          <h2 className="font-display text-2xl text-ink">Link a phone to this screen</h2>
          <p className="mt-1 text-ink-soft">For presenting: a report photographed on the linked phone appears in the web app here, and the screen updates by itself.</p>
          <TelegramLink />
        </section>
        <p className="text-sm text-ink-faint">Use sample reports only. Telegram bot chats aren&apos;t end-to-end encrypted{media ? ", and photos, voice notes and questions are read by Google Gemini" : ""}. The bot can&apos;t reach real accounts or the database, and what people add is gone when the server restarts.</p>
      </div>
    </div>
  );
}

export default function TelegramPage() {
  return (
    <div>
      <PageHeader title="Clarity on Telegram">The same companion, rules and safety checks, in a chat app people already use.</PageHeader>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-[2rem] bg-white ring-1 ring-line" aria-busy="true" />}>
        <TelegramContent />
      </Suspense>
    </div>
  );
}
