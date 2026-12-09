# Architecture Decision Records

## Process

- Create one Markdown file per decision, named `YYYY-MM-DD-<kebab-case-slug>.md`.
- Give every record a `Status:` line under the title: `Proposed`, `Accepted`,
  `Accepted, implemented` or `Superseded by <file>`, with a date. Record later edits as `Amended:`
  lines instead of silent changes.
- Include the sections Context, Decision, Consequences and Follow-up. Add Alternatives, Evidence or
  Verification when the decision needs them.
- A record is proposed in a pull request with status `Proposed`. The maintainers accept it by
  merging a pull request that changes the status to `Accepted`.
- Link the record from the pull requests that implement it, and set `Accepted, implemented` when the
  last of them is merged.
- Update the catalog with every new record and every status change. When a record is superseded,
  link both records to each other.

## Catalog

| Date       | Record                                                           | Status   | Decision in one line                                                                                                                         |
| ---------- | ---------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-07 | [Public styling surface](./2026-12-07-public-styling-surface.md) | Proposed | A library declares cascade layers, readable part classes, state selectors and defaulted token contracts; the build emits a manifest of them. |
