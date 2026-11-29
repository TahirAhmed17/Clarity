import type { Metadata } from "next";
import { Suspense } from "react";
import { WhatsAppChat } from "@/components/features/whatsapp-chat";
import { PageHeader } from "@/components/ui/primitives";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Chat (WhatsApp-style mock)" };

async function ChatContent() {
  const { repo, profileId, status } = await loadPageData();
  const [profile, messages] = await Promise.all([repo.getProfile(profileId), repo.listMessages(profileId)]);
  // Same thread as the Home companion: both read listMessages and post to /api/ai/respond.
  return <WhatsAppChat initialMessages={messages.slice(-20)} name={profile?.displayName.split(/[\s(]/)[0] ?? "there"} synthetic={status.mode === "seed" || !!profile?.isSynthetic} />;
}

export default function WhatsAppPage() {
  return (
    <div>
      <PageHeader title="Clarity in a chat">
        How a conversation with Clarity could look in a messaging app. It uses the same companion, the same answers and the same history as Home.
      </PageHeader>
      <Suspense fallback={<div className="mx-auto h-[640px] w-full max-w-sm animate-pulse rounded-[2.5rem] bg-white ring-1 ring-line" aria-busy="true" />}>
        <ChatContent />
      </Suspense>
    </div>
  );
}
