# Contributing to Dykkepedia

Use Norwegian bokmål for interface text and English for code, comments,
commit messages and project notes.

## Pages are edited on the site

Anyone in Norway can edit a page on the site. Use pull requests for code.
`content/docs.json` holds the imported documents. Subsequent edits live in
the database and take precedence over the imported version.

## Getting started

Follow the [local setup](README.md#run-it-locally). No secrets are required.
The public data dump supplies pictures. Maintainers can request access to
the private archive for changes to the MediaWiki import.

## Branches and pull requests

- Branch from `develop` and open your pull request against it. Keep one
  feature or fix per branch.
- Maintainers review and merge. Don't force-push a branch others are working
  on.

## Checks

Run the [repository checks](README.md#checks) before opening a pull request.
Tests live in `tests/` (Vitest).

## Commits

- Make small, focused commits. Stage files by explicit path with
  `git add path/to/file`. Next.js regenerates `next-env.d.ts` during
  type checking, development and builds. Keep it out of Git.
- Subject: a lower-case type, a colon, and what the change does in plain
  words, as in the history: `feat:`, `fix:`, `docs:`, `refactor:`, `style:`,
  `perf:`, `test:`, `chore:`. For example
  `fix: the feedback button steps aside on phones while a place card is open`.
  Use the body to say why, when that isn't obvious.

## Text on the site

- Keep labels concise. Avoid instructions that repeat obvious controls.
- Every text written for the site (labels, hints, notices, error messages) is
  listed in [`docs/authored-content.md`](docs/authored-content.md). Add or
  update its entry in the same pull request. Text on the wiki's pages belongs
  to its writers and is not listed.
- This site is Dykkepedia, the next version of it. The earlier wiki is
  «forrige versjon av Dykkepedia» (or named by year), never «den gamle
  Dykkepedia» or an outside source.
- The content licence lives in `lib/licence.ts`. Use it; don't write it out
  again elsewhere.

## Larger changes

A change that takes several steps gets one short note in `docs/`: the goal,
the checks that decide when it is done, dated decisions with their reasons,
and what you found, with evidence. The commits record the progress. The
`docs/execplan-*.md` files are records of finished work.

## Data and privacy

- Never commit a database, an `.env` file, or a large file. Pictures belong in
  the database, not in git.
- Don't add personal data to the repository: no IP addresses (the site never
  shows them), and no visitor data from the database. If you find personal
  data here that shouldn't be public, report it privately as described in
  [SECURITY.md](SECURITY.md).
- `data/` and `scripts/` are not deployed; whatever the site reads while it
  runs lives in `content/` or the database.

## Licence of contributions

By contributing, you agree that your code is licensed under the
[GNU Affero General Public License v3.0 only](LICENSE), and any text or
pictures under CC BY-NC-SA 3.0, as described in [NOTICE.md](NOTICE.md).
