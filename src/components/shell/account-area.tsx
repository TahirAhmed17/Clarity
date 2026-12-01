import { Badge, SyntheticBadge } from "@/components/ui/primitives";
import { resolveIdentity } from "@/server/auth/identity";

/** Header identity: synthetic demo badge, legacy local mode, or the signed-in account with sign-out. */
export async function AccountArea() {
  const identity = await resolveIdentity().catch(() => null);
  if (!identity || identity.kind === "demo") return <SyntheticBadge />;
  if (identity.kind === "shared") return <Badge tone="neutral">Local single-user mode</Badge>;
  return (
    <div className="flex items-center gap-2">
      <span className="hidden max-w-48 truncate text-sm text-ink-soft sm:inline" title={identity.email ?? undefined}>
        {identity.email}
      </span>
      <form action="/api/auth/sign-out" method="post">
        <button type="submit" className="rounded-full px-3 py-1.5 text-sm font-semibold text-ink ring-1 ring-line hover:bg-white focus-visible:outline-2 focus-visible:outline-teal-ink">
          Sign out
        </button>
      </form>
    </div>
  );
}
