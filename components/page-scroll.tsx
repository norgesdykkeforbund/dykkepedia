"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef } from "react";

/**
 * Where classic scrollbars make the page an app shell (app/globals.css, `[data-page]`), the page scrolls in
 * `[data-page]` rather than in the document, and this puts back what the browser does only for the document:
 *
 * - Back and forward return to where the page was. Its position is kept per address in sessionStorage while it
 *   scrolls, and put back when a traversal has rendered the page it goes to. Within a page (only the `#` changes)
 *   and after a reload it is not: the page stays where it is, or starts at the top.
 * - Space, Page Up/Down, the arrows, Home and End scroll the page before anything has been clicked, and after a
 *   link in the header: the browser scrolls from the focused element up, and neither the body nor the header is
 *   inside the scroller. On such a key, the scroller takes the focus (without a ring) and the browser scrolls it.
 *   Nothing is focused before that, so Tab still starts in the header.
 *
 * Next.js scrolls a new page into view by itself (`scrollIntoView`), and anchors and `scrollIntoView` work on any
 * scroller. Where the document scrolls, this does nothing.
 */
export function PageScroll() {
  const pathname = usePathname();
  const restore = useRef<{ path: string; top: number } | null>(null);
  const shown = useRef<string | null>(null);

  // The browser handles regular headings. Earlier inline citations used
  // cite_note-3 and cite_ref-3, sometimes with a name or repetition suffix.
  useEffect(() => {
    const followCitation = () => {
      const anchor = location.hash.slice(1);
      const match = /^cite_(note|ref)-(?:[^\d].*?[-_])?(\d+)(?:-\d+)?$/.exec(anchor);
      if (!match || document.getElementById(anchor)) return;
      const [, kind, number] = match;
      // Heading-only references became plain source entries at import.
      const omitted = [...document.querySelectorAll('[id^="cite_ref-"]')].filter(el => Number(el.id.slice(9)) < Number(number));
      const target = (kind === "ref" ? "fn-ref-" : "fn-") + (Number(number) - omitted.length);
      document.getElementById(target)?.scrollIntoView();
    };
    followCitation();
    window.addEventListener("hashchange", followCitation);
    return () => window.removeEventListener("hashchange", followCitation);
  }, [pathname]);

  useEffect(() => {
    const page = shell();
    if (!page) return;
    const save = () => {
      try {
        sessionStorage.setItem(KEY + address(), String(Math.round(page.scrollTop)));
      } catch {}
    };
    const onPopState = () => {
      // Read now: until the page it goes to is rendered, the one leaving may still scroll under the new address.
      if (location.pathname !== shown.current) restore.current = { path: location.pathname, top: saved(address()) };
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !SCROLL_KEYS.has(event.key)) return;
      const target = event.target;
      if (target !== document.body && !(target instanceof HTMLAnchorElement && !page.contains(target))) return;
      page.tabIndex = -1;
      page.focus({ preventScroll: true });
    };
    page.addEventListener("scroll", save, { passive: true });
    window.addEventListener("popstate", onPopState);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      page.removeEventListener("scroll", save);
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  // Runs when a new page has been rendered, before it is drawn.
  useLayoutEffect(() => {
    shown.current = location.pathname;
    const target = restore.current;
    restore.current = null;
    const page = shell();
    if (page && target && target.path === location.pathname) scrollBack(page, target.top);
  }, [pathname]);

  return null;
}

/** The element the page scrolls in: `[data-page]` in the shell, otherwise the document. */
export function pageScroller(): Element {
  return shell() ?? document.scrollingElement ?? document.documentElement;
}

const KEY = "dykkepedia:scroll:";
const SCROLL_KEYS = new Set([" ", "PageDown", "PageUp", "ArrowDown", "ArrowUp", "Home", "End"]);

/** `[data-page]` when it is the scroller. Read from the layout's mark, which is there before any script runs, not from the CSS, which may not be applied yet when this mounts. */
function shell(): HTMLElement | null {
  return document.documentElement.dataset.scrollbars === "classic" ? document.querySelector<HTMLElement>("[data-page]") : null;
}

function address() {
  return location.pathname + location.search;
}

function saved(key: string) {
  try {
    return Number(sessionStorage.getItem(KEY + key)) || 0;
  } catch {
    return 0;
  }
}

/** Puts the page back at `top`; while what comes in below is still too short for that, tries again for up to a second, until the reader scrolls. */
function scrollBack(page: HTMLElement, top: number) {
  const until = performance.now() + 1000;
  const stop = new AbortController();
  const attempt = () => {
    page.scrollTop = top;
    if (Math.abs(page.scrollTop - top) <= 1 || performance.now() > until) stop.abort();
    else requestAnimationFrame(() => !stop.signal.aborted && attempt());
  };
  for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) window.addEventListener(type, () => stop.abort(), { once: true, passive: true, signal: stop.signal });
  attempt();
}
