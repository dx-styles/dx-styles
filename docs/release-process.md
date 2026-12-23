# Release Process

The repository uses Changesets for versioning and GitHub Actions for CI and publishing.

## Local Changeset

Add a changeset for each package-facing change:

```sh
bun run changeset
```

Use patch, minor, and major according to the public `dx-styles` API impact.

## CI

Pull requests run:

```sh
bun run ci
```

The CI workflow installs dependencies with `bun install --frozen-lockfile` and then runs lint,
typecheck, tests, and build.

## Publishing

`release/1.x` is the 1.x line. Its release workflow (`release.yml`) runs on pushes to that branch
and has two jobs:

- `version` runs `changesets/action`, which opens or updates the version pull request while
  changesets are pending.
- `publish` runs only when no changesets are pending, that is after a version pull request has
  merged. It runs `bun run ci`, publishes to npm and creates the GitHub release.

Publishing authenticates through [npm trusted publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC) instead of a long-lived token, so no repository secret is required. The trust relationship is
configured on npmjs.com for the `dx-styles` package and points at this repository and the
`release.yml` workflow. The workflow needs:

- `permissions: id-token: write` (grants the OIDC token)
- npm >= 11.5.1 at publish time (the workflow updates npm before publishing)

The package has public `publishConfig` with npm provenance enabled. Publishing is performed by the
release workflow after Changesets creates a versioned release state.

### Dist-tag

`bun run release` (`tooling/release.ts`) chooses the npm dist-tag when it publishes, from what
`npm view dx-styles dist-tags.latest` says:

- while that is a 1.x version, it runs `changeset publish`, which publishes under `latest`;
- once it is a 2.x version, it runs `changeset publish --tag latest-1`, so a 1.x patch never moves
  `latest` back;
- when it cannot read a version, or the version is neither 1.x nor 2.x, it stops, and nothing is
  published.

### GitHub release

`changeset publish` makes a local tag only, and `changesets/action` would mark the release of a 1.x
patch as the Latest release on GitHub even after 2.0.0. So the workflow sets
`createGithubReleases: false`, and when something was published, its next step creates the release
with the CHANGELOG entry of the version:

```sh
gh release create "v$VERSION" --title "v$VERSION" --target "$GITHUB_SHA" --latest=<true|false> --notes-file <entry>
```

`--latest` is `true` while the dist-tag is `latest` and `false` once it is `latest-1`. With
`--target`, GitHub creates the tag at the version commit.

If the job fails between the two, npm has the version and a re-run publishes nothing, so it creates
no release. Create it by hand then: the same command, with the version commit as `--target` and the
output of `bun tooling/release-notes.ts` as the notes.
