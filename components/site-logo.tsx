import "./site-logo.css";
import { BUBBLES, LOGO, MARK } from "./site-logo-markup";

/**
 * The header's logo: a picture the browser fetches once and keeps (public/logo/, written by scripts/logo/build.ts),
 * with only the diver's bubbles drawn into the page, so the link around it can set them going: while the link is
 * hovered or focused the diver breathes out three puffs of bubbles, which play to their end even when the pointer
 * leaves sooner (site-logo.css, components/site-header.tsx; nothing moves for a reader who asks for less motion,
 * and phones have no hover). A server component, handed to the header from app/layout.tsx.
 *
 * From 480 px the picture is the 2008 logo, redrawn, with a short arrow that ends level with the diver's hands, so
 * the word is as large as the row allows. The diver, the «y» and the arrow hang below the word, so the picture is
 * moved down until the word itself, cap line to baseline, sits in the middle of the row (1 px above it): 4 px at
 * 33 px high, 5.5 px at 40. From 560 px there is room beside the menu for the larger size.
 * Below 480 px there is room only for the mark, the diver holding the D (the logo's left 178 of 577 units), 42 px
 * high, 36 px under 360 px, in a span as wide as the mark plus the 8 px each side. The row's upper edge is nearer
 * there, so the bubbles rise less far.
 *
 * The bubbles' <svg> lies over the picture's left end with the mark's viewBox, so its units match the picture's at
 * either size. The outer span is as high as the row and cuts off what leaves it, so the bubbles stay in the header.
 * It reaches 8 px past the picture on both sides without taking room, and carries the link's focus ring, drawn
 * inside its edge: a ring around the link itself would be cut off by the top of the window. Expects `group` on the
 * link, which carries the accessible name; the picture's alt text is empty.
 */
export function SiteLogo({ beta = false }: { beta?: boolean }) {
  return (
    <span className="-mx-2 flex h-full w-[86.4px] items-center overflow-hidden rounded-lg px-2 group-focus-visible:outline group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-ring min-[360px]:w-[98.1px] min-[480px]:w-auto">
      <span className="relative block aspect-[178/91] h-9 flex-none [--dl-rise:.7] min-[360px]:h-[42px] min-[480px]:aspect-[577/91] min-[480px]:h-[33px] min-[480px]:translate-y-1 min-[480px]:[--dl-rise:1] min-[560px]:h-10 min-[560px]:translate-y-[5.5px]">
        <picture>
          <source media="(min-width: 480px)" srcSet={beta ? "/logo/dykkepedia-beta-on-dark.svg" : LOGO.src} width={LOGO.width} height={LOGO.height} />
          <img src={beta ? "/logo/dykkepedia-mark-beta-on-dark.svg" : MARK.src} width={MARK.width} height={MARK.height} alt="" className="block h-full w-full" />
        </picture>
        <svg
          viewBox={BUBBLES.viewBox}
          aria-hidden="true"
          focusable="false"
          className="pointer-events-none absolute left-0 top-0 aspect-[178/91] h-full overflow-visible"
          dangerouslySetInnerHTML={{ __html: BUBBLES.inner }}
        />
      </span>
    </span>
  );
}
