import Link from "@/components/hover-prefetch-link";
import { createElement, Fragment, type ReactNode } from "react";
import { imageSource, mediaUrl } from "@/lib/media-url";
import { cn } from "@/lib/utils";
import { wikiHref } from "@/lib/wiki-namespaces";
import { MATHML_ATTRS, MATHML_TAGS, inlineText } from "@/lib/doc/model";
import type { Block, DiffMark, ImageRef, Inline, ListBlock, MathNode } from "@/lib/doc/model";
import { MediaImage } from "@/components/media-image";

/** Render inline nodes. Links to other archive pages stay inside the app. */
export function InlineContent({ nodes, footnotePrefix = "fn" }: { nodes: Inline[]; footnotePrefix?: string }) {
  return (
    <>
      {nodes.map((node, index) => (
        <Fragment key={index}>
          <Marked mark={node.diff}>{renderInline(node, footnotePrefix)}</Marked>
        </Fragment>
      ))}
    </>
  );
}

/** Text a comparison of two versions marks as added (green) or removed (red, struck through). */
export function Marked({ mark, children }: { mark: DiffMark | undefined; children: ReactNode }) {
  if (mark === "ins") return <ins className="diff-ins">{children}</ins>;
  if (mark === "del") return <del className="diff-del">{children}</del>;
  return <>{children}</>;
}

/** Classes for a whole part (a block, list item, picture or table cell) a comparison marks. */
export function markClass(mark: DiffMark | undefined, kind: "block" | "frame" | "cell" = "block"): string | undefined {
  return mark ? `diff-${kind}-${mark}` : undefined;
}

function renderInline(node: Inline, prefix: string): ReactNode {
  switch (node.t) {
    case "text":
      return node.v;
    case "strong":
      return (
        <strong>
          <InlineContent nodes={node.c} footnotePrefix={prefix} />
        </strong>
      );
    case "em":
      return (
        <em>
          <InlineContent nodes={node.c} footnotePrefix={prefix} />
        </em>
      );
    case "sup":
      return (
        <sup>
          <InlineContent nodes={node.c} footnotePrefix={prefix} />
        </sup>
      );
    case "sub":
      return (
        <sub>
          <InlineContent nodes={node.c} footnotePrefix={prefix} />
        </sub>
      );
    case "code":
      return <code>{node.v}</code>;
    case "math":
      return <Formula node={node} />;
    case "br":
      return <br />;
    case "ref":
      return (
        <sup className="ml-0.5">
          <a href={`#${prefix}-${node.n}`} id={`${prefix}-ref-${node.n}`} className="no-underline" aria-label={`Fotnote ${node.n}`}>
            [{node.n}]
          </a>
        </sup>
      );
    case "link": {
      const children = <InlineContent nodes={node.c} footnotePrefix={prefix} />;
      if (node.kind === "page") return <Link href={wikiHref(node.href)}>{children}</Link>;
      if (node.kind === "category") return <Link href={`/oversikt?kategori=${encodeURIComponent(node.href)}`}>{children}</Link>;
      if (node.kind === "media") return <a href={mediaUrl(node.href) ?? "#"}>{children}</a>;
      return (
        <a href={node.href} rel="noopener noreferrer nofollow" target="_blank">
          {children}
        </a>
      );
    }
  }
}

/** Render a whitelisted MathML tree; the browser typesets it. */
function mathElement(node: MathNode | string, key: number, display?: boolean): ReactNode {
  if (typeof node === "string") return node;
  if (!MATHML_TAGS.has(node.tag)) return null;
  const props: Record<string, string | number> = { key };
  for (const [name, value] of Object.entries(node.attrs ?? {})) if (MATHML_ATTRS.has(name)) props[name] = value;
  if (node.tag === "math" && display) props.display = "block";
  return createElement(node.tag, props, ...node.children.map((child, index) => mathElement(child, index)));
}

export function Formula({ node, display }: { node: Extract<Inline, { t: "math" }>; display?: boolean }) {
  if (!node.tree) return <span className="whitespace-nowrap">{node.text}</span>;
  return <>{mathElement(node.tree, 0, display)}</>;
}

/** A paragraph that holds nothing but one formula is shown as a centred equation. */
function onlyFormula(content: Inline[]) {
  const visible = content.filter((node) => !(node.t === "text" && !node.v.trim()));
  return visible.length === 1 && visible[0].t === "math" ? visible[0] : null;
}

export function WikiContent({ blocks, className, aliases }: { blocks: Block[]; className?: string; aliases?: ReadonlyMap<string, string[]> }) {
  return (
    <div className={cn("prose prose-slate max-w-none [overflow-wrap:anywhere] prose-headings:scroll-mt-[calc(var(--sticky-top)+1rem)] prose-headings:text-ink prose-p:leading-7 prose-img:my-0", className)}>
      {blocks.map((block, index) =>
        block.diff ? (
          <div key={index} className={markClass(block.diff)}>
            <BlockView block={block} />
          </div>
        ) : (
          <BlockView key={index} block={block} aliases={block.type === "heading" ? aliases?.get(block.id) : undefined} />
        )
      )}
    </div>
  );
}

function BlockView({ block, aliases }: { block: Block; aliases?: string[] }) {
  switch (block.type) {
    case "heading": {
      const Tag = `h${block.level}` as "h2" | "h3" | "h4";
      return (
        <Tag id={block.id}>
          {aliases?.map((id) => <span key={id} id={id} className="block scroll-mt-[calc(var(--sticky-top)+1rem)]" />)}
          {block.diffText ? <InlineContent nodes={block.diffText} /> : block.text}
        </Tag>
      );
    }
    case "paragraph": {
      const formula = onlyFormula(block.content);
      if (formula) {
        return (
          <div className="not-prose scroll-x my-5 overflow-y-hidden py-1 text-lg">
            <Formula node={formula} display />
          </div>
        );
      }
      return (
        <p className={cn(block.indent ? "border-l-2 border-border pl-4" : undefined, block.indent === 2 && "ml-4", (block.indent ?? 0) >= 3 && "ml-8")}>
          <InlineContent nodes={block.content} />
        </p>
      );
    }
    case "list":
      return <ListView list={block} />;
    case "image":
      return <Figure image={block.image} float={block.float} framed={block.framed} />;
    case "gallery":
      return (
        <figure className="not-prose my-6">
          <div className={cn("grid gap-2", block.images.length === 2 ? "grid-cols-2" : "grid-cols-2 sm:grid-cols-3")}>
            {block.images.map((image, index) => (
              <GalleryItem key={`${image.file}-${index}`} image={image} />
            ))}
          </div>
          {block.caption && block.caption.length > 0 ? (
            <figcaption className="mt-2 text-sm text-muted-foreground [&_a]:text-link">
              <InlineContent nodes={block.caption} />
            </figcaption>
          ) : null}
        </figure>
      );
    case "table":
      return (
        // Scrolls sideways when wider than the text, without a scrollbar (app/globals.css); focusable so the keyboard can scroll it.
        <div className="not-prose scroll-x my-6 rounded-xl border border-border bg-card" tabIndex={0} role="region" aria-label={block.caption ? inlineText(block.caption) : "Tabell"}>
          <table className="w-full border-collapse text-sm">
            {block.caption ? (
              <caption className="border-b border-border bg-muted px-3 py-2 text-left font-semibold">
                <InlineContent nodes={block.caption} />
              </caption>
            ) : null}
            <tbody>
              {block.rows.map((row, rowIndex) => (
                <tr key={rowIndex} className="border-b border-border last:border-0">
                  {row.map((cell, cellIndex) => {
                    const Cell = cell.header ? "th" : "td";
                    return (
                      <Cell
                        key={cellIndex}
                        colSpan={cell.colspan}
                        rowSpan={cell.rowspan}
                        scope={cell.header ? (rowIndex === 0 ? "col" : "row") : undefined}
                        className={cn("px-3 py-2 text-left align-top", cell.header && "bg-muted/60 font-semibold text-ink", markClass(cell.diff, "cell"))}
                      >
                        <InlineContent nodes={cell.content} />
                      </Cell>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "youtube":
      return (
        <Embed
          title="YouTube-video"
          src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(block.id)}`}
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
        />
      );
    case "vimeo":
      return <Embed title="Vimeo-video" src={`https://player.vimeo.com/video/${encodeURIComponent(block.id)}`} allow="fullscreen; picture-in-picture" />;
    case "sketchfab":
      return <Embed title="3D-modell (Sketchfab)" src={`https://sketchfab.com/models/${encodeURIComponent(block.id)}/embed`} allow="autoplay; fullscreen; xr-spatial-tracking" />;
    case "pre":
      return <pre className="whitespace-pre-wrap">{block.text}</pre>;
    case "hr":
      return <hr />;
    case "references":
      return (
        <section aria-label="Fotnoter" className="not-prose mt-10 border-t border-border pt-4">
          <h2 className="font-display text-lg font-bold text-ink">Kilder og fotnoter</h2>
          <ol className="mt-2 list-decimal space-y-1 pl-6 text-sm text-muted-foreground [&_a]:text-link">
            {block.items.map((item, index) => (
              <li key={index} id={`fn-${index + 1}`}>
                <InlineContent nodes={item} />{" "}
                <a href={`#fn-ref-${index + 1}`} aria-label="Tilbake til teksten" className="no-underline">
                  ↩
                </a>
              </li>
            ))}
          </ol>
        </section>
      );
  }
}

function ListView({ list }: { list: ListBlock }) {
  const Tag = list.ordered ? "ol" : "ul";
  return (
    <Tag>
      {list.items.map((item, index) => (
        <li key={index} className={markClass(item.diff, "cell")}>
          <InlineContent nodes={item.content} />
          {item.children.map((child, childIndex) => (
            <ListView key={childIndex} list={child} />
          ))}
        </li>
      ))}
    </Tag>
  );
}

/** The caption of a picture, and the «Foto» name of one uploaded in the editor. */
function Caption({ image }: { image: ImageRef }) {
  return (
    <>
      {image.caption ? <InlineContent nodes={image.caption} /> : null}
      {image.caption && image.credit ? " · " : null}
      {image.credit ? `Foto: ${image.credit}` : null}
    </>
  );
}

/**
 * A picture in the text. A framed one floats beside the text from 640px, 42% wide; floats on the same side clear each
 * other, so two in a row stack instead of standing side by side and leaving the text a narrow strip (Spring, 2026-12-06).
 */
function Figure({ image, float, framed }: { image: ImageRef; float: "left" | "right" | "none"; framed: boolean }) {
  const source = imageSource(image);
  if (!source || !image.width || !image.height) return null;
  const { src, unoptimized } = source;
  const portrait = image.height > image.width;
  return (
    <figure
      className={cn(
        "not-prose my-6",
        framed && float === "right" && "sm:float-right sm:clear-right sm:mb-5 sm:mt-1 sm:ml-6 sm:w-[42%]",
        framed && float === "left" && "sm:float-left sm:clear-left sm:mb-5 sm:mt-1 sm:mr-6 sm:w-[42%]",
        !framed && portrait && "mx-auto max-w-sm"
      )}
    >
      <a href={src} data-lightbox data-unoptimized={unoptimized ? "" : undefined} data-width={image.width} data-height={image.height} className="block overflow-hidden rounded-xl bg-muted">
        <MediaImage src={src} unoptimized={unoptimized} alt={image.alt ?? ""} width={image.width} height={image.height} sizes={framed ? "(min-width: 640px) 320px, 100vw" : "(min-width: 768px) 720px, 100vw"} className="h-auto w-full" />
      </a>
      {image.caption || image.credit ? (
        <figcaption className="mt-2 text-sm leading-6 text-muted-foreground [&_a]:text-link">
          <Caption image={image} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function GalleryItem({ image }: { image: ImageRef }) {
  const source = imageSource(image);
  if (!source || !image.width || !image.height) return null;
  // An uploaded picture's small copy in the grid; the large one enlarged.
  const thumb = image.upload ? imageSource(image, "liten")!.src : source.src;
  return (
    <figure className="min-w-0">
      <a href={source.src} data-lightbox data-unoptimized={source.unoptimized ? "" : undefined} data-width={image.width} data-height={image.height} className={cn("relative block aspect-[4/3] overflow-hidden rounded-lg bg-muted", markClass(image.diff, "frame"))}>
        <MediaImage src={thumb} unoptimized={source.unoptimized} alt={image.alt ?? ""} fill sizes="(min-width: 640px) 240px, 50vw" className="object-cover transition-transform duration-300 hover:scale-[1.03]" />
      </a>
      {image.caption || image.credit ? (
        <figcaption className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">
          <Caption image={image} />
        </figcaption>
      ) : null}
    </figure>
  );
}

function Embed({ title, src, allow }: { title: string; src: string; allow: string }) {
  return (
    <div className="not-prose my-6 overflow-hidden rounded-xl border border-border bg-muted">
      <iframe src={src} title={title} allow={allow} allowFullScreen loading="lazy" referrerPolicy="strict-origin-when-cross-origin" className="aspect-video w-full" />
    </div>
  );
}
