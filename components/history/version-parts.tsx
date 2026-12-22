import { HoverPrefetchLink } from "@/components/hover-prefetch-link";
import { cn } from "@/lib/utils";
import { contributorHref } from "@/components/accounts/contributor-href";
import { type Version, wikiHref } from "@/lib/version";

/** Who made a version: a link to their profile, or «anonym» (IP addresses are never shown). */
export function Who({ version, className }: { version: Pick<Version, "by" | "source" | "key">; className?: string }) {
  const { by, source, key } = version;
  if (!by) return <span className={cn("text-muted-foreground", className)}>anonym</span>;
  return (
    <HoverPrefetchLink href={source === "site" && key !== "import" ? contributorHref(by.name) : wikiHref(by.slug)} className={cn("text-link hover:underline", className)}>
      {by.name}
    </HoverPrefetchLink>
  );
}

const count = new Intl.NumberFormat("nb-NO");

/** How much bigger or smaller a version is than the one before, as the old wiki showed it. */
export function SizeChange({ delta, className }: { delta: number | null; className?: string }) {
  if (delta === null) return null;
  const sign = delta > 0 ? "+" : delta < 0 ? "−" : "±";
  return (
    <span
      title="Endring i størrelse fra versjonen før"
      className={cn("tabular text-xs font-semibold", delta > 0 ? "text-level-1" : delta < 0 ? "text-danger-ink" : "text-muted-foreground", className)}
    >
      {sign}
      {count.format(Math.abs(delta))}
    </span>
  );
}

/** Marks a version made in the previous version of Dykkepedia (the MediaWiki at dykkepedia.com). */
export function OldWikiBadge() {
  return <span className="whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">forrige versjon</span>;
}
