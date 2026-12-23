"use client";

import Link from "@/components/hover-prefetch-link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { AccountLink } from "@/components/accounts/account-link";
import { accountsEnabled } from "@/lib/accounts/enabled";
import { SiteSearch } from "@/components/site-search";

const NAV = [
  { href: "/", label: "Kart", match: (path: string) => path === "/" },
  { href: "/oversikt", label: "Oversikt", match: (path: string) => path.startsWith("/oversikt") || path.startsWith("/wiki/") },
  { href: "/ny", label: "Legg til", match: (path: string) => path.startsWith("/ny") },
  { href: "/om", label: "Om", match: (path: string) => path.startsWith("/om") },
];

/**
 * The diver stops breathing out (owner, 2026-12-05): each bubble on its way up finishes its rise and fades, the ones
 * still waiting their turn don't start, and the bubbles' CSS animations are given no further rounds. When the last
 * has gone, `data-dl` comes off; is the pointer back on the logo by then, the diver starts again.
 */
function lastBreath(link: HTMLElement) {
  const rising: Promise<unknown>[] = [];
  for (const animation of link.getAnimations({ subtree: true })) {
    if (!(animation instanceof CSSAnimation) || animation.animationName !== "dl-rise" || !animation.effect) continue;
    const { currentIteration } = animation.effect.getComputedTiming();
    if (currentIteration == null) {
      animation.cancel();
    } else {
      animation.effect.updateTiming({ iterations: currentIteration + 1 });
      rising.push(animation.finished);
    }
  }
  void Promise.allSettled(rising).then(() => {
    link.removeAttribute("data-dl");
    if (!link.matches(":hover")) return;
    link.getBoundingClientRect(); // let the old animations end before new ones begin
    link.setAttribute("data-dl", "");
  });
}

/**
 * Full width, so the logo lines up with the map's side panel. On wide screens
 * the search starts where the map does, right of the 400px panel; on narrow
 * ones it has a row of its own; the height of both is `--header-h` (app/globals.css). The line under it is an inset
 * shadow, not a border, so the header is exactly that high: the map page fills the window below it to the pixel.
 *
 * `logo` is the picture inside the link to the map (components/site-logo.tsx). It comes from the layout, so it
 * stays out of this file's script; it shows the link's focus ring itself. Hovered with a mouse or focused from the
 * keyboard, the link gets `data-dl`, which sets the diver breathing out (components/site-logo.css). Leaving stops
 * the breathing without making the bubbles vanish: see `lastBreath`.
 */
export function SiteHeader({ logo }: { logo: ReactNode }) {
  const pathname = usePathname() ?? "/";
  return (
    <header className="sticky top-0 z-[1000] shrink-0 bg-primary text-primary-foreground shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)]">
      <div className="grid h-[var(--header-h)] grid-cols-[auto_minmax(0,1fr)] grid-rows-[3.5rem_3rem] items-center gap-x-2 px-3 min-[360px]:px-4 lg:flex lg:gap-x-4">
        <Link
          href="/"
          onPointerEnter={(event) => event.pointerType !== "touch" && event.currentTarget.setAttribute("data-dl", "")}
          onFocus={(event) => event.currentTarget.matches(":focus-visible") && event.currentTarget.setAttribute("data-dl", "")}
          onPointerLeave={(event) => event.pointerType !== "touch" && !event.currentTarget.matches(":focus-visible") && lastBreath(event.currentTarget)}
          onBlur={(event) => !event.currentTarget.matches(":hover") && lastBreath(event.currentTarget)}
          onAnimationEnd={(event) => event.animationName === "dl-rise" && (event.target as Element).matches(".dl-b circle:last-child") && event.currentTarget.removeAttribute("data-dl")}
          className="group flex h-14 items-center gap-2.5 text-primary-foreground no-underline focus-visible:outline-none lg:w-[calc(400px-2rem)]" aria-label="Dykkepedia – til kartet">
          {logo}
        </Link>
        <nav aria-label="Hovedmeny" className="ml-auto flex h-14 items-center gap-0.5 sm:gap-1 lg:order-3">
          {NAV.map((item) => {
            const active = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative whitespace-nowrap rounded-md px-1 py-2 text-[13px] font-semibold min-[360px]:px-2 min-[360px]:text-sm text-primary-foreground/75 no-underline transition-colors hover:bg-white/10 hover:text-primary-foreground sm:px-3",
                  active && "text-primary-foreground after:absolute after:inset-x-1 min-[360px]:after:inset-x-2 after:-bottom-[9px] sm:after:inset-x-3 after:h-[3px] after:rounded-full after:bg-accent"
                )}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="col-span-full mb-2 flex min-w-0 gap-2 lg:contents">
          <Suspense fallback={<div className="h-10 flex-1 lg:order-2 lg:flex-none lg:w-[26rem]" />}>
            <SiteSearch className="min-w-0 flex-1 lg:order-2 lg:w-[26rem] lg:flex-initial" />
          </Suspense>
          {accountsEnabled && <div className="shrink-0 whitespace-nowrap lg:order-4"><AccountLink header /></div>}
          <a href="https://ndf.no/" className="flex size-10 shrink-0 items-center justify-center rounded-lg outline-offset-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white lg:order-5">
            {/* The owl occupies the left 434 px of the 442 px tall footer logo. */}
            <Image unoptimized src="/logo/norges-dykkeforbund.png" width={1641} height={442} className="size-9 object-cover object-left lg:size-10" alt="Norges Dykkeforbund" />
          </a>
        </div>
      </div>
    </header>
  );
}

