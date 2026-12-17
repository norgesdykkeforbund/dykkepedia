# Dykkepedia

Dykkepedia v2 continues the Norwegian diving wiki started in 2008. See the
[README](README.md) for local setup, architecture and data sources.

## Working with the owner

- Start with the [roadmap](docs/roadmap-2026-12.md). Group questions at the
  start of a batch. Work through independent steps without waiting for a reply.
- Ask before deleting files, tables, rows or backups, force-pushing, merging
  any branch (including a worktree branch), or making a costly decision the
  owner hasn't settled. Ask before changing anything outside this repository
  except deploys and database writes covered by the agreed batch.
- Track new work and completion criteria in the roadmap. For multi-step work,
  write one short note in `docs/` with the goal, checks, dated decisions,
  reasons and evidence. Keep progress in commits. The `execplan*.md` files
  are historical records.
- Answer the question directly. For completed work, lead with the result.
  Use headings only when they help. If something is blocked, say what
  remains and ask for a specific decision only if the owner needs to make it.

## Writing and editing

- Write interface text in Norwegian bokmål. Keep labels short and omit
  instructions that repeat the controls. Preserve useful warnings and privacy
  notices. Update [authored content](docs/authored-content.md) with UI changes.
  Keep contributors' article text separate from interface copy.
- Call the earlier wiki «forrige versjon av Dykkepedia» or use the year.
  Never call it «den gamle Dykkepedia» or cite dykkepedia.com as an external
  source. The earlier address belongs in the site's history.
- Use `lib/licence.ts` for the content licence. Write code, commit messages
  and project notes in English.
- Before changing imports, editing or page structure, check the
  [compatibility review](docs/wiki-compatibility.md) for effects on existing
  pages, links, history and attribution.

## Checks and publication

- Work directly on `develop` and push to `origin` as you go. The pull request
  workflow in [CONTRIBUTING](CONTRIBUTING.md) is for external contributors.
- Run the [repository checks](README.md#checks). Review the diff, fix issues
  that would block a merge, and report anything unverified and where you looked.
- Stage explicit paths. Never use `git add -A`. Leave incidental changes to
  `next-env.d.ts` out of commits.
- Never commit secrets, databases, raw archives, private data or large files.
  The `backup` remote contains history removed for privacy. Never push from
  it to `origin`.
- Check the roadmap for deployment holds. Within an agreed batch, deploy
  finished features after checks pass unless the owner has paused deployment.
  Ask first outside the batch. Use only `scripts/deploy.sh`.
- Follow the [maintainer procedures](docs/maintenance.md) for production
  access, backups, deployment, smoke tests and data releases. Ask before
  making a full database copy.
