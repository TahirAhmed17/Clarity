"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: string };
type Group = { label: string; items: Item[] };

/** Icon paths are simple 24px strokes (no icon library dependency). */
export const NAV_GROUPS: Group[] = [
  {
    label: "Your health",
    items: [
      { href: "/app", label: "Home", icon: "M3 11.5 12 4l9 7.5M5.5 10v9.5h13V10" },
      { href: "/app/insights", label: "Results", icon: "M4 19V9m5.3 10V5m5.4 14v-7M20 19v-4" },
      { href: "/app/body", label: "Body", icon: "M12 4.5a2 2 0 1 0 0 .01M8 9h8l-1 5h-2l-.5 6h-1L11 14H9z" },
      { href: "/app/plan", label: "Plan", icon: "M5 5h14v15H5zM9 3v4m6-4v4M8.5 12l2 2 4-4" },
    ],
  },
  {
    label: "Go further",
    items: [
      { href: "/app/preventive", label: "Preventive", icon: "M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6zM9 12l2 2 4-4" },
      { href: "/app/food", label: "Food", icon: "M7 3v8a2 2 0 0 0 4 0V3M9 11v10M16 3c-1.7 0-3 2-3 5s1 4 3 4v9" },
      { href: "/app/discover", label: "Discover", icon: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm3.5 5.5-2 5-5 2 2-5z" },
    ],
  },
  {
    label: "Your records",
    items: [
      { href: "/app/timeline", label: "Timeline", icon: "M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z" },
      { href: "/app/profile", label: "Profile", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 8a7 7 0 0 1 14 0" },
    ],
  },
  {
    label: "Demos",
    items: [
      { href: "/app/telegram", label: "Telegram", icon: "M20.5 4.5 3.5 11l5.5 2.2m11.5-8.7L9 13.2m11.5-8.7-3 14.5L9 13.2m0 0V19l3-3.6" },
      { href: "/app/whatsapp", label: "Chat (mock)", icon: "M4 19.5 5.3 15A8 8 0 1 1 8.5 18.4zM8.5 10.5h7m-7 3h4.5" },
    ],
  },
];

export const NAV_ITEMS: Item[] = NAV_GROUPS.flatMap((g) => g.items);
/** The four destinations on the phone's bottom bar; everything else is under More. */
const MOBILE_PRIMARY = ["/app", "/app/insights", "/app/body", "/app/plan"];

function Icon({ d }: { d: string }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function useActive() {
  const path = usePathname();
  return (href: string) => (href === "/app" ? path === "/app" : path === href || path.startsWith(`${href}/`));
}

export function SideNav() {
  const isActive = useActive();
  return (
    <nav aria-label="Main" className="flex flex-col gap-4">
      {NAV_GROUPS.map((group) => (
        <div key={group.label}>
          <p className="mb-1 px-4 text-xs font-medium text-ink-faint">{group.label}</p>
          <ul className="flex flex-col gap-0.5">
            {group.items.map((item) => (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={isActive(item.href) ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-full px-4 py-2 text-sm font-medium text-ink-soft transition-colors hover:bg-mint-soft hover:text-ink",
                    isActive(item.href) && "bg-ink text-white hover:bg-ink hover:text-white",
                  )}
                >
                  <Icon d={item.icon} />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

export function BottomNav() {
  const isActive = useActive();
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const sheetId = useId();
  const more = NAV_ITEMS.filter((i) => !MOBILE_PRIMARY.includes(i.href));
  const moreActive = more.some((i) => isActive(i.href));

  // Close the sheet after navigating, and on Escape.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reacting to a route change
  useEffect(() => setOpen(false), [path]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      {open && (
        <div id={sheetId} className="absolute inset-x-0 bottom-full border-t border-line bg-white/98 px-4 pt-3 pb-4 shadow-[var(--shadow-soft)] backdrop-blur">
          <nav aria-label="More pages">
            {NAV_GROUPS.map((g) => {
              const items = g.items.filter((i) => !MOBILE_PRIMARY.includes(i.href));
              if (!items.length) return null;
              return (
                <div key={g.label} className="mb-2">
                  <p className="mb-1 text-xs font-medium text-ink-faint">{g.label}</p>
                  <ul className="grid grid-cols-2 gap-1">
                    {items.map((item) => (
                      <li key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={isActive(item.href) ? "page" : undefined}
                          className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-sm text-ink-soft", isActive(item.href) && "bg-mint-soft font-semibold text-teal-ink")}
                        >
                          <Icon d={item.icon} />
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </nav>
        </div>
      )}
      <nav aria-label="Main" className="grid grid-cols-5 border-t border-line bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        {NAV_ITEMS.filter((i) => MOBILE_PRIMARY.includes(i.href)).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-ink-faint", isActive(item.href) && "text-teal-ink")}
          >
            <Icon d={item.icon} />
            {item.label}
          </Link>
        ))}
        <button
          type="button"
          aria-expanded={open}
          aria-controls={sheetId}
          onClick={() => setOpen((o) => !o)}
          className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-ink-faint", (open || moreActive) && "text-teal-ink")}
        >
          <Icon d="M5 12h.01M12 12h.01M19 12h.01" />
          More
        </button>
      </nav>
    </>
  );
}
