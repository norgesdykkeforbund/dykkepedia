import { accountsEnabled } from "@/lib/accounts/enabled";
import { AccountLink } from "@/components/accounts/account-link";
import { Phone } from "lucide-react";
import Link from "@/components/hover-prefetch-link";
import Image from "next/image";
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
            <Link href="/personvern" className="text-muted-foreground underline">Personvern</Link>
            <Link href="/rettigheter" className="text-muted-foreground underline">Rettigheter</Link>
            <Link href="/developers" className="text-muted-foreground underline">For utviklere</Link>
            {accountsEnabled && <AccountLink />}
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground">
            <span>For agenter:</span>
            <a href="/llms.txt" className="underline">llms.txt</a>
            <a href="/openapi.json" className="underline">OpenAPI</a>
            <a href="/data/dive-sites.geojson" className="underline">GeoJSON-eksport</a>
            <a href="/data/README.md" className="underline">Datakatalog</a>
          </p>
        </div>
        <div className="shrink-0 md:order-last">
          <a href="https://ndf.no/" className="inline-flex rounded-lg bg-primary px-3 py-2 outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring">
            <Image unoptimized src="/logo/norges-dykkeforbund.png" width={1641} height={442} className="h-auto w-32" alt="Norges Dykkeforbund" />
          </a>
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
            Kart © OpenStreetMap. Sjødybder og tidevann: Kartverket. Vær og hav: MET Norway, Open-Meteo. <Link href="/rettigheter#kilder" className="underline">Lisenser</Link>
          </p>
        </div>
      </div>
    </footer>
  );
}
