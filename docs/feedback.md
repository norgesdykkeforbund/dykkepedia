# Feedback form

## Where feedback goes

The floating button and footer link open a popover. On phones the form
slides up from the bottom. The floating button is hidden on the feedback
page, in moderation and while creating or editing a page. Without JavaScript
the link opens `/tilbakemelding`. Sending requires JavaScript.

`POST /api/tilbakemelding` stores messages in `feedback`. Read and mark them
handled at `/moderering` with an [admin account](accounts.md). There is no email notification.
The optional reply address is private. The [proxy](../proxy.ts) restricts
submissions to Norway and allows admin moderation from abroad.

## Checks

- `bun run typecheck`, `bun run lint`, `bun run test` (`tests/feedback.test.ts` covers the server-side validation).
- In a browser at 1280 px and 390 px: from a place page, the footer link opens the form with the page filled in; sending shows the thank-you; the message is listed in `/moderering` with its page link and e-mail, and can be marked handled and back. Hiding and showing a comment still works there.
- With script off, the footer link and the form page still open, and the form says it needs JavaScript.

## Decisions

- 2026-12-05. Keep `/tilbakemelding?fra=<path>` for direct links and as a fallback for the popover.
- 2026-12-05. Sent by `fetch` as JSON, like comments, to `POST /api/tilbakemelding`, with the guards of `lib/guards.ts`: same-origin, the `website` honeypot, 5 per 10 minutes per address. No second form-post path for browsers without script; the form says so instead.
- 2026-12-05. The page is stored only when it is a path on this site (one leading `/`, no `//`, no spaces or control characters, at most 300 characters); anything else is stored as no page rather than refusing the message, because the value becomes a link in `/moderering`. The form itself and `/_not-found` count as no page.
- 2026-12-05. The e-mail check is loose (something@something.something) but refuses `?`, `&`, `#`, `/` and quotes, since the address becomes a `mailto:` link. It is only ever returned by the moderation API.
- 2026-12-05. A new table `feedback` (id, body, email, page, voter, created_at, handled), created when missing like the others; nothing existing is altered. The site sends no e-mail.
- 2026-12-05. All moderation routes share one key check, `moderatorRefusal` in `lib/moderation.ts` (merged with the check-ins work, which had moved the same check there).

## Discoveries

- `usePathname()` gives the path percent-encoded (`/wiki/M%C3%B8llesteinvraket`); it is stored that way, a valid link, and shown decoded.
- In `next dev`, a 404 thrown by `notFound()` in `/wiki/[slug]` has its footer only in the RSC payload, not the HTML; once loaded, the link is there with its path (checked in a browser for `/wiki/Finnes_ikke_side`). `/om`, `/oversikt`, place pages and a plain unknown path have it in the HTML. Not yet checked in a production build, where an unknown path may render as `/_not-found` (then sent as no page).
