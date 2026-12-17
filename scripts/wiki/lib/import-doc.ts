import type { EntryDetail } from "@/lib/content/types";
import { docFromDetail } from "@/lib/doc/page-doc";

/** All imported pages retain their source order. New pages use their kind's template. */
export function importDoc(detail: EntryDetail) {
  return docFromDetail(detail, { preserveOrder: true });
}
