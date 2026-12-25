"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { type Filters, filtersFromParams, filtersToParams } from "@/lib/filters";

/** Non-filter parameters that survive filter changes. */
const KEEP = ["sted", "vis", "sort", "trafikk", "fra", "til"];

/**
 * Filters live in the URL so a view can be shared. Updates use the history
 * API, which the App Router keeps in sync with useSearchParams without a
 * server round-trip.
 */
export function useUrlFilters() {
  const params = useSearchParams();
  const filters = useMemo(() => filtersFromParams(params), [params]);

  const update = useCallback(
    (next: Filters, extra: Record<string, string | null> = {}) => {
      const current = new URLSearchParams(window.location.search);
      const kept: Record<string, string | null> = {};
      for (const key of KEEP) kept[key] = current.get(key);
      const query = filtersToParams(next, { ...kept, ...extra }).toString();
      // Pass null, not window.history.state: that state carries Next's own marker, and the
      // router ignores replaceState calls that carry it, so useSearchParams would never update.
      window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    },
    []
  );

  const setParam = useCallback(
    (key: string, value: string | null) => {
      update(filtersFromParams(new URLSearchParams(window.location.search)), { [key]: value });
    },
    [update]
  );

  return { filters, setFilters: update, setParam, params };
}
