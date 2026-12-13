import type { Metadata } from "next";
import { Suspense } from "react";
import { ReportUpload, WearableUpload } from "@/components/features/upload-forms";
import { PageHeader } from "@/components/ui/primitives";
import { mediaAvailability } from "@/server/ai/media";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Add data" };

async function ReportSection() {
  const { env } = await loadPageData();
  return <ReportUpload media={mediaAvailability(env).ok} />;
}

export default function UploadPage() {
  return (
    <div>
      <PageHeader title="Add your data">
        Files are checked for type, size and content before anything is read. For the demo, use the synthetic files in the <code>samples/</code> folder.
      </PageHeader>
      <div className="grid gap-5">
        <Suspense fallback={<div className="h-56 animate-pulse rounded-[var(--radius-card)] bg-white ring-1 ring-line" aria-busy="true" />}>
          <ReportSection />
        </Suspense>
        <WearableUpload />
      </div>
    </div>
  );
}
