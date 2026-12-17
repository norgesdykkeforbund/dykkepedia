# Dykkepedia

Dykkepedia v2 continues the Norwegian diving wiki started in 2008. See the
[README](README.md) for local setup, architecture and data sources.

## Working independently

- Check the [roadmap](docs/roadmap-2026-12.md) for decisions and release holds.
  Carry agreed work through implementation, verification and cleanup. Choose
  sensible defaults for reversible details. Investigate failures, fix their
  causes and follow CI through to completion.
- Ask only for decisions that need the owner. Group related questions and
  keep working on independent tasks. Reuse approvals within their scope.
- Get approval before discarding someone else's work, deleting durable data
  or backups, merging branches, force-pushing, incurring costs or changing
  external systems beyond the agreed scope. Preserve unknown files.
- Record lasting decisions and outstanding release work in the roadmap or
  the relevant feature note. Keep routine progress in commits.
- Answer directly. Mention material assumptions, verification gaps and any
  decision still needed. Use headings when they help.

## Generated files

- Install locked dependencies, run local services and create isolated test
  workspaces as needed. Clean up disposable builds, dependencies, caches and
  synthetic fixtures you created, including in system temporary directories.
  These steps need no confirmation. Keep requested previews running.
- Verify ownership and exact paths before cleanup. Never use a blanket clean.
  Ignored paths can also hold secrets, uploads, databases and backups.
  Keep those and any active workspace intact.
- Keep generated output out of Git and deployment inputs. When a build
  dirties the checkout, fix the tracking or ignore rule and test a clean build.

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
- Stage explicit paths. Never use `git add -A`.
- Never commit secrets, databases, raw archives, private data or large files.
  The `backup` remote contains history removed for privacy. Never push from
  it to `origin`.
- Check the roadmap for deployment holds. Within an agreed batch, deploy
  finished features after checks pass unless the owner has paused deployment.
  Ask first outside the batch. Use only `scripts/deploy.sh`.
- Follow the [maintainer procedures](docs/maintenance.md) for production
  access, backups, deployment, smoke tests and data releases. Ask before
  making a full database copy.
