"use client";

import Link from "@/components/hover-prefetch-link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Menu, X } from "lucide-react";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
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

/** Keep the map height stable by opening narrow navigation over the page. */
export function SiteHeader({ logo }: { logo: ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!menu.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggle.current?.focus();
    };
    const wide = window.matchMedia("(min-width: 64rem)");
    const close = () => setOpen(false);
    wide.addEventListener("change", close);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      wide.removeEventListener("change", close);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <header className="sticky top-0 z-[1000] shrink-0 bg-primary text-primary-foreground shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)]">
      <div className="site-header-row flex h-[var(--header-h)] items-center gap-1 px-2 min-[360px]:gap-2 min-[360px]:px-3 sm:px-4 lg:gap-4">
        <Link
          href="/"
          onPointerEnter={(event) => event.pointerType !== "touch" && event.currentTarget.setAttribute("data-dl", "")}
          onFocus={(event) => event.currentTarget.matches(":focus-visible") && event.currentTarget.setAttribute("data-dl", "")}
          onPointerLeave={(event) => event.pointerType !== "touch" && !event.currentTarget.matches(":focus-visible") && lastBreath(event.currentTarget)}
          onBlur={(event) => !event.currentTarget.matches(":hover") && lastBreath(event.currentTarget)}
          onAnimationEnd={(event) => event.animationName === "dl-rise" && (event.target as Element).matches(".dl-b circle:last-child") && event.currentTarget.removeAttribute("data-dl")}
          className="group flex h-14 shrink-0 items-center text-primary-foreground no-underline focus-visible:outline-none xl:w-[calc(400px-2rem)]" aria-label="Dykkepedia – til kartet">
          {logo}
        </Link>
        <Suspense fallback={<div className="h-10 min-w-0 flex-1 lg:max-w-[26rem]" />}>
          <SiteSearch className="min-w-0 flex-1 lg:max-w-[26rem]" />
        </Suspense>
        <nav ref={menu} aria-label="Hovedmeny" className="ml-auto shrink-0">
          <button
            ref={toggle}
            type="button"
            aria-expanded={open}
            aria-controls="main-navigation"
            aria-label={open ? "Lukk meny" : "Meny"}
            onClick={() => setOpen(!open)}
            className="grid size-10 place-items-center rounded-lg hover:bg-white/10 aria-expanded:bg-white/10 lg:hidden"
          >
            {open ? <X aria-hidden /> : <Menu aria-hidden />}
          </button>
          <div
            id="main-navigation"
            className={cn(
              "absolute right-2 top-full mt-1 w-52 max-lg:max-h-[calc(100dvh-var(--header-h)-0.5rem)] max-lg:overflow-y-auto rounded-xl bg-primary p-2 shadow-float lg:static lg:mt-0 lg:flex lg:w-auto lg:items-center lg:gap-1 lg:p-0 lg:shadow-none",
              !open && "hidden"
            )}
          >
            {NAV.map(item => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={item.match(pathname) ? "page" : undefined}
                className={cn(
                  "relative block whitespace-nowrap rounded-md px-3 py-3 text-sm font-semibold text-primary-foreground/80 no-underline hover:bg-white/10 hover:text-primary-foreground lg:py-2",
                  item.match(pathname) && "text-primary-foreground max-lg:bg-white/15 lg:after:absolute lg:after:inset-x-3 lg:after:-bottom-[9px] lg:after:h-[3px] lg:after:rounded-full lg:after:bg-accent"
                )}
              >
                {item.label}
              </Link>
            ))}
            {accountsEnabled && (
              <div className="mt-1 border-t border-white/20 pt-1 lg:ml-3 lg:mt-0 lg:border-0 lg:pt-0">
                <AccountLink header onClick={() => setOpen(false)} />
              </div>
            )}
          </div>
        </nav>
        <a href="https://ndf.no/" className="flex size-10 shrink-0 items-center justify-center rounded-lg outline-offset-2 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white">
          {/* The owl occupies the left 434 px of the 442 px tall footer logo. */}
          <Image unoptimized src="/logo/norges-dykkeforbund.png" width={1641} height={442} className="size-9 object-cover object-left lg:size-10" alt="Norges Dykkeforbund" />
        </a>
      </div>
    </header>
  );
}

