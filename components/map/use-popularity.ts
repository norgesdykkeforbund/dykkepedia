import { useEffect, useState } from "react";
import { useAccountStatus } from "@/components/accounts/account-link";
import type { TrafficRange } from "@/lib/traffic-range";

type Popularity = { range: TrafficRange; views: [string, number][] };
const date = new Intl.DateTimeFormat("nb-NO", { day: "numeric", month: "short", timeZone: "UTC" });

export function usePopularity(params: URLSearchParams) {
  const { admin } = useAccountStatus();
  const enabled = !!admin && params.get("trafikk") === "1";
  const query = new URLSearchParams();
  for (const key of ["fra", "til"]) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  const url = enabled ? "/api/moderering/trafikk?" + query : null;
  const [result, setResult] = useState<{ url: string; range?: TrafficRange; counts?: Map<string, number> }>();
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    void fetch(url, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data: Popularity = await response.json();
        if (!controller.signal.aborted) setResult({ url, range: data.range, counts: new Map(data.views) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ url });
      });
    return () => controller.abort();
  }, [url]);
  const current = result?.url === url ? result : undefined;
  const range = current?.range;
  const period = range ? date.formatRange(new Date(range.from), new Date(range.to)) : "";
  const counts = current?.counts;
  function label(slug: string) {
    const count = counts?.get(slug);
    return count === undefined ? undefined : count.toLocaleString("nb-NO") + (count === 1 ? " sidevisning" : " sidevisninger");
  }
  return { admin, enabled, counts, range, period, label, failed: !!current && !counts };
}
