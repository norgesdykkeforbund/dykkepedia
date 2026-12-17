import type { EntryDetail } from "@/lib/content/types";
import { docFromDetail } from "@/lib/doc/page-doc";

/** Pilot the free body on Spring alone. Never infer a layout from a title at render time. */
export function importDoc(detail: EntryDetail, options: { keepNamedHeadings?: boolean } = {}) {
  return docFromDetail(detail, { ...options, preserveOrder: detail.slug === "Spring" });
}
