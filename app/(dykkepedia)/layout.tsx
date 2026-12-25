import { PageView } from "@/components/page-view";
import { WebMcp } from "@/components/webmcp";
import { FeedbackButton } from "@/components/feedback-link";
import { FeedbackPopover } from "@/components/feedback-popover";
import { Lightbox } from "@/components/lightbox";
import { PageScroll } from "@/components/page-scroll";
import { SiteHeader } from "@/components/site-header";
import { SiteLogo } from "@/components/site-logo";
import { MAX_FEEDBACK_BODY } from "@/lib/feedback";

/** Dykkepedia's pages: the header, then the page, and what floats over it. A club's own site (app/(klubbside)) has its own. */
export default function DykkepediaLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SiteHeader logo={<SiteLogo beta />} />
      <div data-page>{children}</div>
      <Lightbox />
      <FeedbackButton />
      <FeedbackPopover maxLength={MAX_FEEDBACK_BODY} />
      <PageScroll />
      <PageView />
      <WebMcp />
    </>
  );
}
