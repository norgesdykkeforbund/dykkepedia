# Accounts and historical attribution

New members need an invitation. Returning contributors can prove ownership directly. Keep reading and anonymous editing open.
A signed-in editor can publish under a public
name or choose «Lagre anonymt». Vote and comment ownership still uses the
visitor cookie. A profile lists its 100 most recent attributed revisions.

## Local checks

Use the same local SQLite file for the server and both operator commands. Open
[the account page](http://localhost:3000/konto) on the port printed by Next.
Local passkeys belong to localhost. They cannot sign in to dykkepedia.com.

```sh
EDITS_DATABASE_URL=file:data/edits.sqlite bun scripts/accounts/invite.ts
EDITS_DATABASE_URL=file:data/edits.sqlite bun run dev
```

1. Choose «Jeg har en invitasjon». Enter the private code, choose a new
   name and create a passkey. Add a second key on a separate device. Sign out,
   sign back in, revoke the other key and check its session stops working.
2. Verify an optional recovery address. Development writes each message to
   a private file in `data/local-mail/`. Read the newest file for that address.
   Request a recovery code from «Mistet passnøkkelen?». Register a replacement
   and check that all previous sessions and keys have stopped working.
3. Save signed and anonymous edits. Check history, recent changes and the
   public profile. Only signed revisions should link to the profile.
4. Choose «Knytt til tidligere profil» from the login screen or account
   settings. From an archived profile, «Er dette profilen din?» fills in
   the name. Check that signup preserves it. Apply from the new account. Test approval and revocation with a different admin account.
   Check the links in both directions. Neither evidence nor email is public.

## Moderation email · December 23

Admins opt in on /konto using their verified account address. The default is off.
The timer runs at 08:00 Europe/Oslo. Weekly delivery covers activity through
Monday at 08:00. Switching schedules preserves the last processed boundary.
Opting out clears it and opting back in starts with new activity. Demotion
through the role CLI clears the preference. A digest includes counts of new
unhandled feedback, pending profile claims, visible comments (including
check-ins), and visible page uploads. Empty periods are silent. No submitted
text, personal details or photos leave the site in a summary.

The accounts package contains the Bun job and systemd units. Deployment installs
the timer on the droplet. Check `systemctl list-timers dykkepedia-digest.timer`
and `journalctl -u dykkepedia-digest.service`. Failed sends leave the cursor
unchanged for the next run. Run `TZ=Europe/Oslo bun scripts/ci/digest.ts`
with synthetic recipients to check migration and scheduling without sending mail.

## Returning contributors · December 22

The MediaWiki freeze found no authenticated email flags. For an ordinary
member with a unique mailbox, at least five visible article or file revisions
on two or more UTC dates since 2024-01-01 qualify the recorded address for
reclaim without a login at the archive. This excludes the 2023 bulk import,
profile edits and one-day bursts. The cut-off is the freeze at revision 6514.
The claimant must still receive an email code and register a passkey. The
source verification flags are unchanged. The private directory defaults to
requiring archive login if the activity list is missing.

Run `node scripts/accounts/legacy-activity.mjs directory.json --check` on
the new host before changing the old DNS. Use a new filename instead of
`--check` to generate the enriched directory. Preserve the checked snapshot
at cutover and keep it private. The script matches numerical MediaWiki IDs
and excludes administrators and shared mailboxes from the shortcut.

The owner also reviewed the historical top 50 article contributors. Only
the ten surviving account IDs with attached mail are in the private
`reviewedContributorIds` list. The same shared-address and admin checks apply.
Eight qualify, including both already eligible by recent activity. Preserve
the private ID list when refreshing the same archive snapshot. Never match
a historical name without a surviving account and its mailbox.

For everyone else, sign in at the HTTPS archive, open `Spesial:OverforKonto` and
paste the 15-minute signed code at `/konto?profil=1` along with the original
address. The signed ID identifies the account. For eligible contributors the
unique address suffices to request a code. A name supplied from a profile link
must also match. Only the archive receives the password. A matching user
gets a separate single-use email code and registers a fresh passkey. New edits
use `/bidragsyter/[name]`. Linking historical attribution still requires review
because of the 2023 discontinuity.

The owner authorized three private administrator addresses and the existing
sysops. A shared administrator address can enroll only its sysop identity.
The allowlisted address without a historical account uses `/konto?admin=1`
with a new name, emailed code and passkey. A sysop with no password or email
needs independent operator verification. No email-only admin recovery.
Register a spare key immediately.

### Operator setup

Keep the archive read-only. Install the proof page from a reviewed package
on the archive host via `scripts/deploy.sh --mediawiki-transfer`. Keep the
signing key under /etc/dykkepedia-transfer on that host only. Serve the
archive over HTTPS at arkiv.dykkepedia.com. Check anonymous login redirection,
a real signed-in transfer and the public read-only flag before cutover.

Pipe `scripts/accounts/legacy-export.sql` over private SSH using MariaDB's
batch, raw and skip-column-names options to the Bun legacy-import script.
Run `--check` first, then `--out` with a private unused absolute path.
Pass the resulting file and a new destination to `legacy-config.mjs` with
the archive's base64url Ed25519 public key, approved addresses and reviewed
sysop IDs as JSON on stdin. The resulting directory stores keyed mailbox
digests, never plaintext addresses. Keep it outside the release and public
dump, readable only by root and the service. Check the eligible and shared
address counts. Set ACCOUNT_LEGACY_FILE to its absolute path. Retain a
private recovery plan for the directory separately from public exports.
Use ACCOUNT_RESEND_KEY with sending access limited to the verified subdomain
and ACCOUNT_MAIL_FROM for HTTPS delivery. Keep all production credentials
out of the repository and CI. Test with synthetic data using
`bun run test tests/reclaim.test.ts tests/legacy-import.test.ts tests/reclaim-panel.test.tsx`.

### Manual fallback

From «Er dette profilen din?» or `/konto?profil=1`, a contributor without
a code can choose «Be om invitasjon». Test with a known profile and a
synthetic address. Look under «Tilbakemeldinger» in `/moderering`. This
private request includes the canonical profile link and a reply address.
The manual request sends no mail and grants no access. Requests share the feedback rate
limit and are excluded from public exports. Treat all inbox text as
unverified, including messages that resemble invitation requests.

An operator can issue a single-use invitation as above and send the code
privately with a link to the archived profile. Mark the request handled.
The address is neither an identity check nor an account recovery address.
The contributor follows «Er dette profilen din?» again, chooses «Jeg har
en invitasjon», registers a new name and passkey and submits evidence.
Existing members can sign in and submit evidence without an invitation.
Follow the independent review below before approving any link. Neither
old passwords nor private account settings transfer.

## Local moderation

2026-12-17. The owner wants to open `/moderering` while signed out. On a
loopback host with a local SQLite edits database, Next development mode
allows signed-out moderation, including changes. These claim decisions
have no reviewer ID. A signed-in member still needs the admin role.
Production and Vercel always require an administrator. Bind the development
server to loopback when testing private content.

## Invitations and roles

2026-12-17. The owner chose to invite administrators first. A single-use
code expires after 48 hours. Share it privately and never include it in
a URL. The database stores a digest. A verified registration consumes the
code in the same transaction that creates the account, key and session.
Cancelling or failing the passkey prompt leaves the invitation usable.
An invitation always creates a member. Neither a claim nor an invitation
can grant administrator privileges.

Use the account UUID shown at the bottom of «Min konto». Confirm the person's
identity and UUID directly before granting access. Replace ACCOUNT_UUID and
use the server's actual local file.

```sh
EDITS_DATABASE_URL=file:data/edits.sqlite bun scripts/accounts/role.ts ACCOUNT_UUID admin
```

Use `member` to demote. Both changes end existing sessions and invalidate
pending recovery codes. Sign in again to reach «Moderering» from «Min konto».
No browser action grants roles. Never promote a user based on registration
order, a display name or a profile claim.

On an approved production rollout, set the operator process's
`EDITS_DATABASE_URL` to the intended libSQL URL and `EDITS_AUTH_TOKEN`
to a write token in a private environment. Set `NEXT_PUBLIC_ACCOUNTS_ENABLED`
to `true` for a production process. Use `bun scripts/accounts/invite.ts --remote`
and `bun scripts/accounts/role.ts --remote ACCOUNT_UUID admin`. Both commands
refuse implicit remote access. Never paste tokens or invitations into logs.

## Decisions and evidence · 2026-12-17

- The owner could not find profile claims below the recovery settings. The
  direct link `/konto?profil=1` puts the application before key management.
- Members and admins must sign in with a passkey. Only members can opt
  into recovery by verified email. A code only starts replacement of a
  lost key and cannot create a session by itself. Require user verification, a discoverable key and a single-use
  five-minute challenge. Store public keys and session digests. Sessions last
  14 days. Key and recovery settings require a login within ten minutes.
  Email codes expire after 15 minutes. Admins require passkeys for recovery
  as well, so provision a spare before relying on an admin account.
- [The archive review](wiki-compatibility.md) found no verified recovery
  contacts and a break in account continuity in 2023. Reserve public profile
  names. Approval adds reversible links and leaves all original credit intact.
  Check the reference through a previously established independent channel.
  A signed-in edit containing the reference can show current MediaWiki access.
  Verify earlier attribution separately. Decline uncertain claims, never ask
  for passwords or ID documents, and revoke disputed links while reviewing.
  Reviewers cannot decide their own claims. Decisions and evidence are private.
- Chromium virtual authenticators exercised the local flows on a separate
  database at 390 and 1280 px. Checked the invitation, spare key,
  revocation, signed and anonymous edits, admin promotion, claim approval
  and revocation, recovery and invalidation of the old key and sessions.
  Run `bun run test tests/accounts.test.ts tests/invitation.test.ts` for
  overlapping enrollments, origin, role, replay, attribution and claim checks.

## Production hold · 2026-12-17

The owner chose to keep accounts local if the two sites cannot share
passkeys yet. The canonical host returned 404 for `/.well-known/webauthn`.
Do not issue credentials bound to the temporary Vercel hostname. Prefer a
single canonical sign-in origin. Related Origin Requests require support
on the canonical host and in the browser.

Public signup and moving domains are separate decisions. Anonymous editing
remains available from Norway. There is no email-only sign-in.
Production builds default to accounts off. Keep `MODERATION_TOKEN` in place
for existing moderation. Once approved, back up visitor tables, configure
the origin and recovery mail, set `NEXT_PUBLIC_ACCOUNTS_ENABLED=true` for
the build and redeploy. Verify admin access before retiring the old secret.
Account-enabled builds reject the old key.

The public export creates a new file with selected tables. Run
`bun run test tests/public-dump.test.ts` to check exclusion of account data.
Full backups are private. The exporter refuses unreviewed visitor columns.
Check the allowlist when adding columns to any exported table.

## Release checks

Keep staging accounts isolated. Use HTTPS on the canonical dykkepedia.com
origin and redirect www before enrollment. Configure private HTTPS mail or SMTP settings
in [.env.example](../.env.example). Check delivery, real device recovery,
cross-device login and a spare admin passkey. Establish production admin
grants with verified operators before retiring the previous moderation setup.
Review abuse limits across server instances, private evidence retention,
account privacy notices and backups. Keep account tables out of public dumps.
