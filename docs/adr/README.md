# Architecture Decision Records

## Process

- Create one Markdown file per decision, named `YYYY-MM-DD-<kebab-case-slug>.md`.
- Give every record a `Status:` line under the title, with a date: `Proposed`, `Accepted`, `Accepted, implemented`,
  `Rejected`, `Withdrawn` or `Superseded by <file>`. Record later edits as `Amended:` lines instead of silent changes.
- Include the sections Context, Decision, Consequences and Follow-up. Add Alternatives, Evidence or Verification when
  the decision needs them. Evidence that a test page or a build produced goes into the repository with the tests that
  check it.
- A record is proposed in a pull request with status `Proposed` and merged with that status, so that the pull
  requests that implement it can link it. The maintainers accept it by merging a pull request that changes the status
  to `Accepted`, or reject it with one that changes the status to `Rejected`; the author may mark it `Withdrawn` the
  same way.
- Link the record from the pull requests that implement it, and set `Accepted, implemented` when the last of them is
  merged.
- Update the catalog with every new record and every status change. When a record is superseded, link both records to
  each other.

## Catalog

| Date | Record | Status | Decision in one line |
| --- | --- | --- | --- |
| 2026-12-23 | [Cascade layers for libraries](./2026-12-23-cascade-layers.md) | Proposed | A `cascade` option puts every style rule of a library's build in one layer, which may sit inside an application's layer, with sublayers whose roles dx-styles fixes (`tokens`, `themes`, `components`, and `components.reset` for the library's own normalization), names the library declares, and an order statement in every module; a kit built on another orders itself after its base, and applications name their own layers. |
| 2026-12-23 | [Custom property contracts](./2026-12-23-custom-property-contracts.md) | Proposed | Contract leaves with defaults, frozen naming rules and a reference grammar in one naming module, references with fallbacks, an explicit empty value, and optional metadata: internal contracts, a free category label, where the library may declare a property, stability and deprecation. |
| 2026-12-23 | [Global, named and partial themes](./2026-12-23-themes.md) | Proposed | `createGlobalTheme` for defaults and for themes keyed by a selector, returning its contract; readable theme classes; routing to sublayers within fixed ranges; partial themes; extra declarations and at-rule blocks in any theme; stability and deprecation. |
| 2026-12-23 | [Parts, states and variant attributes](./2026-12-23-parts-and-states.md) | Proposed | Readable part classes, derived by default or declared per part, next to private slots; typed states as attributes, classes or pseudo-classes from a plain-data vocabulary; parts and states declared in one call or across modules, with conflict rules and recorded provenance; variant data attributes that a recipe declares; published as plain literals whose strings readers copy. |
| 2026-12-23 | [Styling manifest and cascade diagnostics](./2026-12-23-styling-manifest-and-diagnostics.md) | Proposed | A generated manifest of a library's styling surface, whose property fields follow the Custom Elements Manifest where the concepts match, with cross-file checks, and a read-only check of the application's layer order. |
