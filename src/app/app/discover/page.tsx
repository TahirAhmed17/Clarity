import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoverBrowser } from "@/components/features/discover-browser";
import { PostButton } from "@/components/features/post-button";
import { HERBAL, PRODUCT_CATEGORIES, PRODUCTS } from "@/data/discover/products";
import { Badge, Card, Disclaimer, PageHeader, ProvenanceTag } from "@/components/ui/primitives";
import { rankEvents } from "@/server/events/relevance";
import { loadSnapshot } from "@/server/insights/snapshot";
import { loadPageData } from "@/server/session";

export const metadata: Metadata = { title: "Discover" };

const STATUS: Record<string, { tone: "neutral" | "teal" | "coral" | "mist"; label: string }> = {
  pending: { tone: "mist", label: "Awaiting review" },
  approved: { tone: "teal", label: "Approved (simulated)" },
  changed: { tone: "mist", label: "Changed by reviewer (simulated)" },
  rejected: { tone: "neutral", label: "Not recommended (simulated)" },
};

async function DiscoverContent({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  const { repo, profileId } = await loadPageData();
  const [params, snap, events, requests, suggestions, catalogue] = await Promise.all([
    searchParams,
    loadSnapshot(repo, profileId),
    repo.listEvents(),
    repo.listEventRequests(profileId),
    repo.listSupplementSuggestions(profileId),
    repo.listSupplementCatalogue(),
  ]);
  const ranked = rankEvents(events, snap.context);
  const mode = params.mode === "experiences" ? "experiences" : "products";

  const supplementSection = (
    <div className="grid gap-10">
      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="mb-1 font-display text-2xl">Supplement information</h2>
            <p className="text-sm text-ink-soft">Clarity can point out a category worth discussing. It never sets a dose: only a reviewer can, and here that review is simulated.</p>
          </div>
          <PostButton url="/api/supplements" label="Check what may be relevant" variant="secondary" pendingLabel="Checking…" />
        </div>
        {suggestions.length > 0 && (
          <div className="mb-5 grid gap-3 md:grid-cols-2">
            {suggestions.map((s) => {
              const item = catalogue.find((c) => c.id === s.catalogueId);
              const st = STATUS[s.status];
              return (
                <Card key={s.id} className="p-5">
                  <div className="mb-1 flex flex-wrap gap-2">
                    <Badge tone={st.tone}>{st.label}</Badge>
                    <ProvenanceTag kind={s.status === "pending" ? "ai_interpretation" : "simulated_review"} />
                  </div>
                  <h3 className="font-semibold">{item?.name}</h3>
                  <p className="text-sm text-ink-soft">{s.rationale}</p>
                  {s.reviewerDose && <p className="mt-2 text-sm"><span className="font-semibold">Reviewer dose (simulated):</span> {s.reviewerDose}</p>}
                  {s.reviewerNote && <p className="mt-1 text-sm text-ink-soft">Reviewer note: {s.reviewerNote}</p>}
                </Card>
              );
            })}
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-2">
          {catalogue.map((s) => (
            <Card key={s.id} className="p-5">
              <div className="mb-1 flex gap-2">
                <Badge tone="coral">SAMPLE</Badge>
                <Badge tone="neutral">{s.category}</Badge>
              </div>
              <h3 className="font-semibold text-ink">{s.name}</h3>
              <p className="text-sm text-ink-soft">{s.description}</p>
              <p className="mt-2 text-xs text-ink-faint">When it&apos;s discussed: {s.relevanceNotes}</p>
              <p className="mt-1 text-xs text-ink-faint">Caution: {s.cautionNotes}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );

  return (
    <div className="grid gap-10">
      <DiscoverBrowser
        products={PRODUCTS}
        categories={PRODUCT_CATEGORIES}
        herbal={HERBAL}
        events={ranked}
        requestedIds={requests.filter((r) => r.status !== "cancelled").map((r) => r.eventId)}
        initialMode={mode}
        supplementSection={supplementSection}
      />
      <Disclaimer />
    </div>
  );
}

export default function DiscoverPage({ searchParams }: { searchParams: Promise<{ mode?: string | string[] }> }) {
  return (
    <div>
      <PageHeader title="Discover">Browse products and Tafasa experiences. Clarity is browse-only: it doesn&apos;t sell products or make bookings.</PageHeader>
      <Suspense fallback={<p className="text-ink-soft">Loading…</p>}>
        <DiscoverContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
