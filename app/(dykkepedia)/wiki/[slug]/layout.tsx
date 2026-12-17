import type { ReactNode } from "react";
import { FactsProvider } from "@/components/detail/facts-panel";

export default function WikiLayout({ children }: { children: ReactNode }) {
  return <FactsProvider>{children}</FactsProvider>;
}
