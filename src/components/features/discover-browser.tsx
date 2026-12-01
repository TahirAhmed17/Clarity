"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { PostButton } from "@/components/features/post-button";
import { Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/cn";
import type { DiscoverProduct, HerbalEntry, ProductCategory } from "@/data/discover/products";
import type { RankedEvent } from "@/server/events/relevance";

type Mode = "products" | "experiences";
const HERBAL_CHIP = "Ayurveda & Herbal";
const EXPERIENCE_CHIPS = ["Fitness", "Yoga and movement", "Sports", "Community events", "Studios and classes", "Recovery and wellness"] as const;
/** The demo catalogue's original categories, shown under the Discover filter names. */
const EVENT_CATEGORY: Record<string, string> = { Movement: "Fitness", Sleep: "Recovery and wellness", Nutrition: "Studios and classes" };
const eventCategory = (e: RankedEvent) => EVENT_CATEGORY[e.category] ?? e.category;
const TILE: Record<string, string> = {
  Fitness: "from-mint to-teal/50",
  "Yoga and movement": "from-mist to-aqua/60",
  Sports: "from-lime/50 to-mint",
  "Community events": "from-peach/70 to-mist",
  "Studios and classes": "from-stone to-mint",
  "Recovery and wellness": "from-mist-soft to-sage/60",
};

const norm = (s: string) => s.toLowerCase();

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "shrink-0 rounded-full px-4 py-2 text-sm font-semibold ring-1 transition-colors focus-visible:outline-2 focus-visible:outline-teal-ink",
        active ? "bg-ink text-white ring-ink" : "bg-white text-ink ring-line hover:ring-teal-ink/40",
      )}
    >
      {children}
    </button>
  );
}

function ProductImage({ p, className }: { p: DiscoverProduct; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <div className={cn("grid place-items-center bg-mist-soft text-center text-sm font-semibold text-ink-soft", className)} role="img" aria-label={`${p.imageAlt} (image unavailable offline)`}>
        {p.brand}
      </div>
    );
  }
  // External, verified brand imagery; plain <img> so nothing is proxied or re-hosted.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={p.image} alt={p.imageAlt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} className={cn("object-contain", className)} />;
}

export function DiscoverBrowser({
  products,
  categories,
  herbal,
  events,
  requestedIds,
  initialMode,
  supplementSection,
}: {
  products: DiscoverProduct[];
  categories: ProductCategory[];
  herbal: HerbalEntry[];
  events: RankedEvent[];
  requestedIds: string[];
  initialMode: Mode;
  supplementSection: ReactNode;
}) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [openProduct, setOpenProduct] = useState<DiscoverProduct | null>(null);
  const [whyOpen, setWhyOpen] = useState<string | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (openProduct && !d.open) d.showModal();
    if (!openProduct && d.open) d.close();
  }, [openProduct]);

  function switchMode(next: Mode) {
    setMode(next);
    setCategory(null); // categories differ per mode; the search text is kept
    const url = new URL(window.location.href);
    url.searchParams.set("mode", next);
    window.history.replaceState(null, "", url);
  }

  const q = norm(query.trim());
  const visibleProducts = useMemo(
    () =>
      category === HERBAL_CHIP
        ? []
        : products.filter((p) => (!category || p.category === category) && (!q || norm(`${p.name} ${p.brand} ${p.category} ${p.description} ${p.label.join(" ")}`).includes(q))),
    [products, category, q],
  );
  const visibleHerbal = useMemo(
    () => (category && category !== HERBAL_CHIP ? [] : herbal.filter((h) => !q || norm(`${h.name} ${h.otherNames} ayurveda herbal ${h.traditionalUse}`).includes(q))),
    [herbal, category, q],
  );
  const visibleEvents = useMemo(
    () => events.filter((e) => (!category || eventCategory(e) === category) && (!q || norm(`${e.title} ${e.category} ${eventCategory(e)} ${e.description} ${e.location ?? ""}`).includes(q))),
    [events, category, q],
  );

  const chips = mode === "products" ? [...categories, HERBAL_CHIP] : [...EXPERIENCE_CHIPS];
  const nothing = mode === "products" ? visibleProducts.length + visibleHerbal.length === 0 : visibleEvents.length === 0;
  const clear = () => (setQuery(""), setCategory(null));

  return (
    <div className="min-w-0 space-y-6" data-testid="discover">
      {/* Mode switch */}
      <div role="tablist" aria-label="What to discover" className="inline-flex rounded-full bg-white p-1 ring-1 ring-line">
        {(["products", "experiences"] as const).map((m) => (
          <button
            key={m}
            role="tab"
            type="button"
            aria-selected={mode === m}
            onClick={() => switchMode(m)}
            className={cn("rounded-full px-5 py-2.5 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-teal-ink", mode === m ? "bg-ink text-white" : "text-ink-soft hover:text-ink")}
          >
            {m === "products" ? "Products" : "Experiences"}
          </button>
        ))}
      </div>

      {/* Search + context-sensitive filters */}
      <div className="space-y-3">
        <label htmlFor="discover-search" className="sr-only">
          Search
        </label>
        <input
          id="discover-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={mode === "products" ? "Search protein, creatine, snacks, brands…" : "Search yoga, football, studios, places…"}
          className="h-12 w-full max-w-xl rounded-full bg-white px-5 text-ink ring-1 ring-line outline-none focus-visible:ring-2 focus-visible:ring-teal-ink"
        />
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0" aria-label="Categories">
          <Chip active={!category} onClick={() => setCategory(null)}>
            All
          </Chip>
          {chips.map((c) => (
            <Chip key={c} active={category === c} onClick={() => setCategory(category === c ? null : c)}>
              {c}
            </Chip>
          ))}
        </div>
      </div>

      {nothing && (
        <div className="rounded-[1.25rem] bg-white p-6 text-center ring-1 ring-line" data-testid="discover-empty">
          <p className="font-semibold text-ink">Nothing matches {query ? `"${query}"` : "this filter"}{category ? ` in ${category}` : ""}.</p>
          <button type="button" onClick={clear} className="mt-3 text-sm font-semibold text-teal-ink underline underline-offset-4">
            Clear search and filters
          </button>
        </div>
      )}

      {mode === "products" && (
        <>
          {visibleProducts.length > 0 && (
            <section aria-labelledby="shelf-title">
              <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                <h2 id="shelf-title" className="font-display text-2xl text-ink">
                  Sports nutrition
                </h2>
                <p className="text-sm text-ink-soft">Browse only. Clarity doesn&apos;t sell products or take payment.</p>
              </div>
              <ul className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3">
                {visibleProducts.map((p) => (
                  <li key={p.id} data-testid="product-card" className="flex flex-col overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-line">
                    <button type="button" onClick={() => setOpenProduct(p)} className="block text-left focus-visible:outline-2 focus-visible:outline-teal-ink" aria-label={`Details: ${p.name}`}>
                      <ProductImage p={p} className="aspect-square w-full bg-white p-3" />
                    </button>
                    <div className="flex flex-1 flex-col gap-1 p-3 sm:p-4">
                      <p className="text-xs font-semibold text-teal-ink">{p.brand}</p>
                      <button type="button" onClick={() => setOpenProduct(p)} className="text-left text-sm font-semibold leading-snug text-ink hover:underline">
                        {p.name}
                      </button>
                      <p className="text-xs text-ink-faint">{p.category}</p>
                      <a
                        href={p.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-auto inline-flex h-9 items-center justify-center rounded-full bg-ink px-4 text-sm font-semibold text-white hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-teal-ink"
                      >
                        View product
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {visibleHerbal.length > 0 && (
            <section aria-labelledby="herbal-title" className="rounded-[1.5rem] bg-stone/60 p-5 ring-1 ring-line sm:p-6" data-testid="herbal-shelf">
              <h2 id="herbal-title" className="font-display text-2xl text-ink">
                Ayurveda &amp; Herbal Products
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-stone-ink">
                Educational only. These aren&apos;t recommendations or treatments, and Clarity never suggests starting or stopping a herb based on your health data. Ask a clinician before combining any herb with medicines.
              </p>
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {visibleHerbal.map((h) => (
                  <article key={h.id} className="rounded-[1.25rem] bg-white p-5 ring-1 ring-line" data-testid="herbal-card">
                    <div className="flex flex-wrap items-baseline gap-2">
                      <h3 className="font-display text-xl text-ink">{h.name}</h3>
                      <span className="text-xs text-ink-faint">{h.otherNames}</span>
                    </div>
                    <p className="mt-3 text-sm">
                      <span className="font-semibold text-ink">Traditional use: </span>
                      <span className="text-ink-soft">{h.traditionalUse}</span>
                    </p>
                    <p className="mt-2 text-sm">
                      <span className="font-semibold text-ink">What the evidence says: </span>
                      <span className="text-ink-soft">{h.evidence}</span>
                    </p>
                    <p className="mt-2 text-sm font-semibold text-ink">Safety</p>
                    <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                      {h.safety.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ul>
                    <p className="mt-3 text-xs text-ink-faint">
                      Sources:{" "}
                      {h.sources.map((s, i) => (
                        <span key={s.url}>
                          {i > 0 && " · "}
                          <a href={s.url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
                            {s.label}
                          </a>
                        </span>
                      ))}
                    </p>
                    <a
                      href={`/app/doctor-summary?question=${encodeURIComponent(h.doctorQuestion)}`}
                      className="mt-4 inline-flex h-9 items-center rounded-full bg-white px-4 text-sm font-semibold text-ink ring-1 ring-line hover:ring-teal-ink/40"
                    >
                      Prepare a question for my doctor
                    </a>
                  </article>
                ))}
              </div>
            </section>
          )}

          {!category && !q && supplementSection}
        </>
      )}

      {mode === "experiences" && visibleEvents.length > 0 && (
        <section aria-labelledby="exp-title">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="exp-title" className="font-display text-2xl text-ink">
              Tafasa experiences
            </h2>
            <p className="text-sm text-ink-soft">Sample listings for the demo, not live Tafasa inventory.</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {visibleEvents.map((e) => {
              const cat = eventCategory(e);
              const requested = requestedIds.includes(e.id);
              const open = whyOpen === e.id;
              return (
                <li key={e.id} data-testid="experience-card" className="overflow-hidden rounded-[1.25rem] bg-white ring-1 ring-line">
                  <div className={cn("relative flex h-28 items-end bg-gradient-to-br p-4", TILE[cat] ?? "from-mist to-mint")} aria-hidden>
                    <span className="font-display text-lg text-ink/70">{cat}</span>
                  </div>
                  <div className="p-5">
                    <div className="mb-2 flex flex-wrap gap-2">
                      <Badge tone="coral">Sample listing</Badge>
                      <Badge tone="neutral">{cat}</Badge>
                      {e.relevanceScore > 0 && <Badge tone="teal">Suggested for you</Badge>}
                    </div>
                    <h3 className="font-semibold text-ink">{e.title.replace(/^SAMPLE — /, "")}</h3>
                    <p className="mt-1 text-sm text-ink-soft">{e.description}</p>
                    <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                      <dt className="text-ink-faint">Where</dt>
                      <dd className="text-ink">{e.location ?? "Not given"}</dd>
                      <dt className="text-ink-faint">When</dt>
                      <dd className="text-ink">
                        {e.startsAt ? new Date(e.startsAt).toLocaleString("en-GB", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) : "Not given"}
                      </dd>
                      <dt className="text-ink-faint">Price</dt>
                      <dd className="text-ink">{e.priceText ?? "Not given"}</dd>
                    </dl>
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setWhyOpen(open ? null : e.id)}
                      className="mt-3 text-sm font-semibold text-teal-ink underline decoration-teal/40 underline-offset-4"
                    >
                      Why this was suggested
                    </button>
                    {open && (
                      <div className="mt-2 rounded-2xl bg-mist-soft/70 p-4 text-sm" data-testid="why-suggested">
                        <p className="font-semibold text-ink">{e.signals.length ? "What matched" : "Not personalised"}</p>
                        {e.signals.length ? (
                          <ul className="mt-1 list-disc space-y-1 pl-5 text-ink-soft">
                            {e.signals.map((s) => (
                              <li key={s.label}>{s.label}</li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-1 text-ink-soft">Nothing in your profile or results points to this one. It&apos;s shown as a general wellbeing option.</p>
                        )}
                        <ul className="mt-3 space-y-1 text-ink-soft">
                          <li>
                            <span className="font-semibold text-ink">How it was chosen:</span> a rules-based match between this listing&apos;s topics and your goals, logged symptoms and lab results. No AI.
                          </li>
                          <li>
                            <span className="font-semibold text-ink">Browsing activity:</span> not used.
                          </li>
                          <li>
                            <span className="font-semibold text-ink">Location:</span> not used. Clarity doesn&apos;t know where you are.
                          </li>
                          <li>
                            <span className="font-semibold text-ink">The listing:</span> a curated sample from Clarity&apos;s demo catalogue (synthetic), not a verified live event.
                          </li>
                          <li>
                            <span className="font-semibold text-ink">Not known:</span> your schedule, fitness level, budget or travel distance.
                          </li>
                          <li>This is not a medical assessment.</li>
                        </ul>
                      </div>
                    )}
                    <div className="mt-4">
                      {requested ? (
                        <Badge tone="lime">Sample request recorded. No reservation was made.</Badge>
                      ) : (
                        <PostButton url={`/api/events/${e.id}/request`} label="Sample booking action — not live" variant="soft" pendingLabel="Recording…" />
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Product detail sheet */}
      <dialog
        ref={dialog}
        onClose={() => setOpenProduct(null)}
        aria-labelledby="product-detail-title"
        className="m-auto w-[min(92vw,34rem)] rounded-[1.5rem] bg-white p-0 text-ink shadow-xl backdrop:bg-ink/30"
        data-testid="product-detail"
      >
        {openProduct && (
          <div className="p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-teal-ink">{openProduct.brand}</p>
                <h2 id="product-detail-title" className="font-display text-2xl leading-tight">
                  {openProduct.name}
                </h2>
              </div>
              <button type="button" onClick={() => setOpenProduct(null)} className="rounded-full px-3 py-1.5 text-sm font-semibold ring-1 ring-line hover:bg-canvas">
                Close
              </button>
            </div>
            <ProductImage p={openProduct} className="mt-4 h-56 w-full rounded-2xl bg-canvas p-3" />
            <p className="mt-4 text-sm text-ink-soft">{openProduct.description}</p>
            {openProduct.label.length > 0 && (
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-soft">
                {openProduct.label.map((l) => (
                  <li key={l}>{l}</li>
                ))}
              </ul>
            )}
            <p className="mt-3 text-xs text-ink-faint">
              {openProduct.category} · Listing from {openProduct.source}. Prices, stock and offers are on the retailer&apos;s site; Clarity doesn&apos;t show or check them. Not a health recommendation.
            </p>
            <a
              href={openProduct.url}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="view-product"
              className="mt-4 inline-flex h-11 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-ink/90"
            >
              View product
            </a>
          </div>
        )}
      </dialog>
    </div>
  );
}
