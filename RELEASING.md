# Release Process

The repository uses Changesets for versioning and GitHub Actions for CI and publishing. Two
release lines publish from it.

## Release lines

- `main` is the 2.0 line. Changesets is in pre mode with the tag `next`, so `main` publishes
  prereleases `2.0.0-next.N`, starting at `2.0.0-next.0`, under the `next` dist-tag.
- `release/1.x` is the 1.x line, cut at the tag `v1.7.1`. It publishes 1.7.x patches. Fixes for
  1.x are released only from `release/1.x`, never from `main`.

`latest` stays on 1.x until 2.0.0 is published.

## Changesets

Add a changeset for each package-facing change:

```sh
bun run changeset
```

Use patch, minor, and major according to the public `dx-styles` API impact. A change that touches
only docs that ship in the package (`docs/` is listed in `files`) gets an empty changeset:

```sh
bun run changeset --empty
```

A change to tests, CI or benchmarks alone, which leaves the published package unchanged, gets no
changeset.

While `main` is in pre mode, every version pull request on it gives the next `2.0.0-next.N`,
whatever the bumps of the pending changesets: the `major` changeset that opened the 2.0 line
stays in `.changeset/` until pre mode ends.

## Versioning cadence

- One version pull request is merged on `main` per milestone, and one per fix release.
- A prerelease is named by what it holds: the cascade prerelease, the parts prerelease, the
  manifest prerelease. Each version is recorded when it is released, and each release note says
  what the prerelease holds.
- A fix between milestones is the next `next.N`. Pre mode releases every changeset merged by then,
  so a fix release also ships the unfinished work of the next milestone that has merged.

## CI

Pull requests and pushes to `main` run `bun run ci`, split into jobs, and the suites that need
browsers or take long. A run takes as long as its longest job, so a suite that holds the others up
is split into parallel jobs, which together run every test once.

The workflows and the versions they pin:

- `ci.yml`, on pull requests and pushes to `main`:
  - `ci` (Bun 1.4.3, Node 24.22.0) installs with `bun install --frozen-lockfile` and runs lint,
    typecheck, the build and `bun run test:own`.
  - `tests` (Bun 1.4.3, Node 24.22.0) runs `bun run test:files` in two shards. `test/timings.json`
    has the time of each file and only balances the shards: a file that it lacks still runs.
    `bun run test:files --timings=test/timings.json --update-timings` writes it anew.
  - `browser` (Bun 1.4.3, Node 24.22.0) runs the browser tests in Chromium, Firefox and WebKit,
    and the pipeline matrix. It runs in Playwright's image, which has the three engines; the tag of
    the image is the version of `playwright` in the lockfile, and both move together.
  - `hosts` (Bun 1.4.3, Node 24.22.0) runs the host rows in the same image, Next.js in one job and
    the other hosts in another. Each application is built once and read in the three engines.
  - `frameworks` (Bun 1.4.3, Node 24.22.0) builds the kits and applications of `test/frameworks`
    with their frameworks' own compilers and reads their pages in Chromium, the tests of the layer
    statement in one job and the other ones in another.
  - `type-performance` (Bun 1.4.3, Node 24.22.0) checks the type cost of generated token contracts
    with every supported TypeScript, a third of the cases in each of three jobs.
    `bun run test:type-performance` runs all of them, and `SHARD=1/3` before it the first third.
  - `mixed-mock-minimum-bun` (Bun 1.4.0) runs the mixed-mock test on the oldest Bun that
    `dx-styles/test-support` supports under `mock.module`.
- `host-mistakes.yml`, on pull requests and pushes to `main` that change an application of
  `test/frameworks/statement`, a helper of its tests, or the lockfile or `package.json` of the
  repository or of `test/hosts`. A change of dx-styles' own sources alone does not start it;
  `drift.yml` covers that daily.
  - `host-mistakes` (Bun 1.4.3, Node 24.22.0) runs
    `test/frameworks/statement/host-mistakes.test.ts`: what each host does when an application puts
    its layer statement in a wrong place or leaves out a setting. `bun run test:host-mistakes` runs
    the same tests, and `bun run test:frameworks` leaves them out.
- `drift.yml`, daily, on dispatch and on the version pull request, runs on versions that change
  without a commit. Other pull requests skip it.
  - `mixed-mock-latest-bun` runs the mixed-mock test on the latest Bun.
  - `newest-wyw` (Bun 1.4.3, Node 24.22.0) installs without the frozen lockfile, moves to the
    newest WyW packages in dx-styles' ranges and the newest Lightning CSS, and runs the published
    package tests, the pipeline matrix, the CLI and Rollup builds, and the host rows and the tests
    of `host-mistakes.yml` with the hosts of the lockfile.
- `release.yml`, on pushes to the branch of its line: `version` (Bun 1.4.3) and `publish`
  (Bun 1.4.3, Node 24.22.0), see [Publishing](#publishing).
- `site.yml` (Bun 1.4.3), see [The site](#the-site).

A move of the pinned Bun changes every 1.4.3 together, on both release lines, and the
`BUN_VERSION` of the site's builds in Cloudflare (see [The site](#the-site)). The 1.4.0 of
`mixed-mock-minimum-bun` follows the minimum that dx-styles states. A move of Node changes every
24.22.0 together.

## Publishing

The release workflow (`release.yml`) runs on pushes to the branch of its line and has two jobs:

- `version` runs `changesets/action`, which opens or updates the version pull request while
  changesets are pending. It runs in no environment.
- `publish` needs `version` and runs only when `version` found no pending changesets
  (`hasChangesets == 'false'`), that is after a version pull request has merged. It runs
  `bun run ci`, then `changeset publish` through the action, in the `npm` environment, whose
  deployment branches are `main` and `release/1.x`.

In pre mode the changesets already released are listed in `.changeset/pre.json`, so they do not
count as pending, and `publish` runs after the version pull request merges.

Publishing authenticates through [npm trusted publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC) instead of a long-lived token, so no repository secret is required. The trust relationship is
configured on npmjs.com for the `dx-styles` package and has to name this repository, the
`release.yml` workflow and the `npm` environment. The publish job needs:

- `permissions: id-token: write` (grants the OIDC token)
- npm >= 11.5.1 at publish time (the job updates the npm of its pinned Node to the newest npm 11,
  and `changeset publish` runs that npm)

The package has public `publishConfig` with npm provenance enabled. Only the release workflow
publishes.

## The release run

Merging the version pull request publishes within minutes, so the checks run before the merge:

1. Merging to `main` stops, and the maintainers are told.
2. The workflow runs of the version pull request are approved: changesets opens it with
   `GITHUB_TOKEN`, so GitHub holds its runs until a user with write access approves them.
3. On the head of the version pull request run the CI checks, the browser suite, the pipeline
   fixture, the benchmarks against 1.7.1 (on a machine with no other heavy run), and the
   compatibility tests. A check that the repository does not have yet joins the run when it lands.
4. The checks of downstream projects run against `npm pack` of a clean build of that head: a clean
   checkout, then `bun install --frozen-lockfile && bun run build` with the pinned Bun, then
   `npm pack`. The built files are gitignored and the package has no `prepack` script, so a reused
   checkout would pack a stale build.
5. The npm owner merges the version pull request.
6. The release run is watched. If its `publish` job fails, that run is re-run: it publishes from
   the version commit even after `main` has moved.
7. `npm view dx-styles dist-tags` shows the expected tags (see [Dist-tags](#dist-tags)), and the
   tag `v<version>` exists, points at the version commit and has a GitHub release. Then the release
   is announced with its version and what it holds, and merging resumes.
8. The cross-version test pins move to the version just published (see
   [Cross-version test pins](#cross-version-test-pins)).

### When a check fails before the merge

If a check fails in steps 3 or 4, the run is abandoned and merging resumes. The fix lands first,
while pull requests with changesets wait. The run then restarts at step 1, and every check runs on
the new head of the version pull request.

### 1.x patches

Before 2.0.0, a 1.x patch reaches every `^1` install under `latest`. Its release therefore runs the
checks of downstream projects too, on a clean build of the head of the `release/1.x` version pull
request, before the npm owner merges it, next to the CI checks of `release/1.x` and the dist-tag
check.

## A broken release

A prerelease found broken after it is published is not announced. The npm owner deprecates it and
moves `next` back to the previous prerelease, from their own npm login:

```sh
npm deprecate dx-styles@<version> "<reason>"
npm dist-tag add dx-styles@<previous version> next
```

The workflow can do neither: npm's trusted publishing serves only `npm publish`. A fix
prerelease, the next `next.N`, follows.

A 1.x release found broken goes the same way: the npm owner runs `npm deprecate` on that version
from their own npm login, and a fix patch follows from `release/1.x`.

## Cross-version test pins

Once they land, the cross-version tests pin the previous prerelease. After each prerelease, a pull request without a
changeset moves that pin to the version just published, before the next version pull request
merges.

## Dist-tags

- `next`: prereleases from `main`. In pre mode `changeset publish` passes `--tag next` itself:
  "the tag is what is in versions and is the npm dist tag" (the `pre` command in the
  [`@changesets/cli` README](https://github.com/changesets/changesets/blob/main/packages/cli/README.md);
  see also [Prereleases](https://github.com/changesets/changesets/blob/main/docs/prereleases.md)).
- `latest`: 1.x patches until 2.0.0. npm installs the version that `latest` names whenever it
  satisfies the range, so a 1.x patch under another tag would not reach `^1` installs.
- `latest-1`: 1.x patches from 2.0.0 on. `release/1.x` chooses the tag when it publishes: its
  `release` script, which the first 1.x patch adds, reads `npm view dx-styles dist-tags.latest`
  and publishes under `latest` while that is 1.x, under `latest-1` once it is 2.x, and stops when
  the registry cannot be read.

Why not `v1`: npm refuses a dist-tag that is a valid semver range, and `v1` is one.

Why not `publishConfig.tag`: `changeset publish` passes its own `--tag`, and npm 11 lets that flag
win over `publishConfig.tag`.

On the day 2.0.0 is published, no `release/1.x` version pull request merges until
`npm view dx-styles dist-tags` shows `latest` on 2.0.0: a 1.x release that overlapped the 2.0.0
publish could still read 1.x.

If `latest` ever lands on a wrong version, only the npm owner can repair it, from their own login:

```sh
npm dist-tag add dx-styles@<version> latest
```

After 2.0.0, `next` moves to 2.0.0 only if the npm owner moves it the same way; the dist-tag check
of the release run then covers it.

## GitHub releases

`main` keeps the default of `changesets/action` (`createGithubReleases: true`). Prereleases cannot
be the Latest release on GitHub.

In `changesets/action` v1 a single-package repository pushes the tag `v<version>` and creates the
GitHub release only under `createGithubReleases`. `changeset publish` makes only a local tag, the
action sets no `make_latest`, and a re-run after npm already published makes neither tag nor
release. So `release/1.x` sets `createGithubReleases: false`, and a step that runs when the action
reports `published == 'true'` creates the release:

```sh
gh release create "v$VERSION" --target "$GITHUB_SHA" --latest=<true|false> --notes-file <changelog entry>
```

`--latest` is `true` while the 1.x tag is `latest` and `false` once it is `latest-1`, as the
`release` script chose, so the Latest release on GitHub stays on 2.x from 2.0.0 on. With
`--target`, GitHub creates the tag at the version commit, not at the default branch, which holds
2.0 code, and a re-run keeps the same `GITHUB_SHA`.

If a partial failure left a release out, it is created by hand with the same `gh release create`
and `--target <version commit>`.

## The site

dx-styles.dev, css-in-js.dev and the `llms` docs come from the Cloudflare Worker `dx-styles`
(`wrangler.jsonc`). Cloudflare Workers Builds builds and deploys it from the branch `latest`, and
from no other branch. A merge into `main` or `release/1.x` does not change the site.

The branch follows npm's `latest`, so the site describes the version that an install gets. When the
`publish` job on `main` has published a version that is not a prerelease, its last step moves the
branch to the release commit. If that step fails, move it by hand:

```sh
git push --force origin <release commit>:refs/heads/latest
```

Until 2.0.0 is published, the branch stands on a commit of `main`: the site already describes 2.0,
while `latest` on npm installs 1.x. Releases from `release/1.x` do not move it.

A change that the site needs between two releases, such as a blog post or a corrected typo, merges
into `main` first and then goes onto `latest`:

```sh
git fetch origin
git switch --detach origin/latest
git cherry-pick -x -m 1 <merge commit on main>
git push origin HEAD:refs/heads/latest
```

The next release overwrites the branch, so a commit that is only there is lost. Docs of something
that is not released yet wait for the release.

Two settings of the Worker are only in the Cloudflare dashboard, under Settings > Build > Branch
control: the production branch is `latest`, and "Enable Preview Builds" is off. With preview builds
on, the build of a pull request once replaced dx-styles.dev.

`site.yml` deploys only the GitHub Pages copy, whose github.io address redirects to dx-styles.dev.
On `main` it runs by hand, on `release/1.x` on pushes to that branch.

## Fixes for both lines

A fix that applies to both lines lands first on the branch it belongs to, and its twin pull request
on the other branch names it. Once the naming vectors land, at every prerelease the `1.x` cases of `test/naming-vectors.json` on
`main` are compared with those on `release/1.x`.

## Leaving pre mode

2.0.0 is released with `pre exit`:

1. The pending changesets of the pre period are deleted, the `major` one that opened the 2.0 line
   included.
2. One curated entry for 2.0.0 is written as a new changeset file. A rewritten file would make
   `@changesets/changelog-github` link the commit and pull request that added it.
3. The sentences of `README.md` and `docs/` that name `dx-styles@next` go, and `^2.0.0-next.0` in
   `docs/publishing-a-library.md` becomes `^2.0.0`. From 2.0.0 on, `test/published-package.test.ts`
   fails while one is left.
4. `bun run changeset pre exit` leaves pre mode, and the next version pull request gives 2.0.0.

## 1.x support window

For six months after 2.0.0, 1.x gets fixes for regressions and security problems, and nothing new.
