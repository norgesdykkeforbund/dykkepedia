"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { type Inline, MAX_TEX_LENGTH } from "@/lib/doc/model";
import { Formula } from "@/components/wiki-content";

type MathTools = typeof import("@/lib/doc/math");
type MathInline = Extract<Inline, { t: "math" }>;

let loading: Promise<MathTools> | null = null;

/** KaTeX and the formula builder (lib/doc/math.ts), loaded the first time a formula is opened: readers never load them. */
function loadMath(): Promise<MathTools> {
  loading ??= import("@/lib/doc/math");
  return loading;
}

/**
 * A formula being written: its LaTeX, and the formula as the page will show it
 * (built as the save check builds it), or why it cannot be read.
 */
export function useFormula(initial = "") {
  const [tex, setTex] = useState(initial);
  const [tools, setTools] = useState<MathTools | null>(null);
  useEffect(() => {
    let live = true;
    void loadMath().then((loaded) => {
      if (live) setTools(loaded);
    });
    return () => {
      live = false;
    };
  }, []);
  const value = tex.trim();
  const built = useMemo(() => (tools && value ? tools.mathInline(value) : null), [tools, value]);
  const problem = useMemo(() => (!tools || !value || built?.tree ? null : (tools.texProblem(value) ?? "den bruker noe siden ikke kan vise.")), [tools, value, built]);
  const node: MathInline | null = built?.tree ? built : null;
  return { tex, setTex, node, problem, ready: tools !== null };
}

export type FormulaState = ReturnType<typeof useFormula>;

/** The LaTeX field and, under it, the formula as it will look. Enter uses it; Shift+Enter starts a new line. */
export function FormulaField({ formula, autoFocus, onSubmit }: { formula: FormulaState; autoFocus?: boolean; onSubmit?: () => void }) {
  const id = useId();
  const empty = !formula.tex.trim();
  return (
    <span className="block">
      <label htmlFor={id} className="block text-xs font-semibold text-ink">
        Formel i LaTeX
      </label>
      <textarea
        id={id}
        autoFocus={autoFocus}
        value={formula.tex}
        maxLength={MAX_TEX_LENGTH}
        rows={2}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(event) => formula.setTex(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && !event.shiftKey) {
            event.preventDefault();
            onSubmit?.();
          }
        }}
        placeholder="Z = \frac{P V}{n R T}"
        className="mt-1 block w-full resize-y rounded-md border border-border bg-background p-2 font-mono text-sm text-foreground focus:border-ring focus:outline-none"
      />
      <span aria-live="polite" className="mt-2 flex min-h-11 items-center overflow-x-auto rounded-md bg-muted/60 px-3 py-2 text-base text-foreground">
        {empty ? (
          <span className="text-xs text-muted-foreground">Forhåndsvisning</span>
        ) : !formula.ready ? (
          <span className="text-xs text-muted-foreground">Laster …</span>
        ) : formula.node ? (
          <Formula node={formula.node} display />
        ) : (
          <span className="text-xs text-danger-ink">Formelen kan ikke leses: {formula.problem}</span>
        )}
      </span>
    </span>
  );
}
