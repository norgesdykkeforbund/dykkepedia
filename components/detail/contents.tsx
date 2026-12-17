import type { Block } from "@/lib/doc/model";
import { cn } from "@/lib/utils";

export function contentsHeadings(blocks: Block[]) {
  return blocks.flatMap((block) => (block.type === "heading" && block.level <= 3 && block.diff !== "del" ? [{ id: block.id, text: block.text, level: block.level }] : []));
}

type Headings = ReturnType<typeof contentsHeadings>;

export function ContentsMenu({ headings, className }: { headings: Headings; className?: string }) {
  return (
    <details className={cn("rounded-xl border border-border bg-card px-4 py-3", className)}>
      <summary className="cursor-pointer text-sm font-semibold text-ink">Innhold</summary>
      <TocList headings={headings} />
    </details>
  );
}

export function TocList({ headings }: { headings: Headings }) {
  return (
    <ol className="mt-2 space-y-1.5 text-sm">
      {headings.map((heading) => (
        <li key={heading.id} className={heading.level === 3 ? "pl-3" : undefined}>
          <a href={`#${heading.id}`} className="text-muted-foreground hover:text-foreground hover:underline">
            {heading.text}
          </a>
        </li>
      ))}
    </ol>
  );
}
