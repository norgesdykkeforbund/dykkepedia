import { accountsEnabled } from "@/lib/accounts/enabled";
import { AccountLink } from "@/components/accounts/account-link";
import { Phone } from "lucide-react";
import Link from "@/components/hover-prefetch-link";
import { FeedbackLink } from "@/components/feedback-link";
import { SITE_LICENCE } from "@/lib/licence";

export function Footer() {
  return (
    <footer className="mt-auto border-t border-border bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 text-sm sm:px-6 md:flex-row md:items-start md:justify-between">
        <div className="space-y-3">
          <p className="font-display text-base font-bold text-ink">Dykkepedia</p>
          <p className="inline-flex items-center gap-2 font-semibold text-danger-ink">
            <Phone className="size-4" aria-hidden />
            Dykkerulykke? Ring{" "}
            <a href="tel:113" className="underline">
              113
            </a>
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <FeedbackLink />
            <Link href="/siste-endringer" className="text-muted-foreground underline">
              Siste endringer
            </Link>
            <Link href="/om#personvern" className="text-muted-foreground underline">Personvern</Link>
            {accountsEnabled && <AccountLink />}
          </p>
        </div>
        <div className="max-w-sm space-y-2 leading-6 text-muted-foreground">
          <p>
            Innholdet er tilgjengelig under{" "}
            <a href={SITE_LICENCE.url} className="underline">
              {SITE_LICENCE.short}
            </a>
            , med mindre annet er angitt.
          </p>
          <p>
            Kart © OpenStreetMap. Sjødybder og tidevann: Kartverket. Vær og hav: MET Norway, Open-Meteo. <Link href="/om#kilder" className="underline">Lisenser</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
