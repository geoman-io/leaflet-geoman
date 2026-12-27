---
name: releasing-leaflet-geoman
description: "Releases @geoman-io/leaflet-geoman-free: prep commit, v<version> git tag, the Release GitHub Actions workflow that publishes to npm, the GitHub release notes, and the docs-site changelog. Use when asked to release, publish, cut a version or patch, tag, or prep a release of Leaflet-Geoman Free, or to bring its changelogs up to date after a release. Leaflet-Geoman Pro has its own skill in the leaflet-geoman-pro repository."
---

# Releasing Leaflet-Geoman Free

Only the `Release` GitHub Actions workflow (`.github/workflows/release.yml`) publishes this package, and a pushed `v<version>` git tag starts it. Never run `npm publish` or `pnpm publish` yourself, and never ask anyone for an npm token or a manual publish: the workflow publishes with npm trusted publishing and provenance, which no local command can reproduce.

A release is finished when all five of these are true, not when the workflow turns green:

1. npm serves the version.
2. `master` contains the release (stable 2.x releases).
3. The GitHub release notes hold the changelog entries.
4. The docs site lists the version in the Free changelog.
5. You reported the four results above to the person who asked.

## Release lines

- 2.x releases come from `develop`, the default branch. After publishing, the workflow merges `develop` into `master`.
- v3 releases come from `v3`. Its workflow publishes a version with a prerelease part, such as `3.0.0-beta.1`, under npm's `beta` dist-tag as a GitHub prerelease and skips the merge into `master`. Leaflet-Geoman Pro v3 builds on a published Free, so Free releases first.

Pushing a tag publishes to npm, and npm never lets a version number be reused. Push a tag only when the owner asked for that release. A request to prepare a release covers the prep pull request and stops before the tag.

## 1. Prep pull request

Use the next patch version unless told otherwise.

1. Branch from the release branch (`develop` for 2.x).
2. Set `version` in `package.json`.
3. In `CHANGELOG.md`, rename `## [Unreleased]` to `## [<version>] - <YYYY-MM-DD>` with today's date, and add an empty `## [Unreleased]` above it.
4. Check the entries against `git log v<previous version>..origin/develop --oneline`. Every change a user of the package can notice needs an entry under `### Added`, `### Changed` or `### Fixed`, written as what the user sees. Add the missing ones.
5. Commit as `chore(release): prep v<version>`, open the pull request against the release branch, and squash-merge it once CI is green.

The prep commit changes only `package.json` and `CHANGELOG.md`.

## 2. Tag

Tag the merged prep commit, which must be the head of the release branch:

```bash
git fetch origin
git tag v<version> origin/develop
git push origin v<version>
```

The tag must be `v` plus the `package.json` version, or the workflow stops at its "Check version" step.

## 3. Watch and verify

```bash
gh run list --workflow=release.yml --limit 1
gh run watch <run id> --exit-status
npm view @geoman-io/leaflet-geoman-free version dist-tags
```

The workflow packs the package, creates the GitHub release with the tarball, publishes to npm, and merges `develop` into `master`. npm can take about ten minutes after a green run to list the version and serve the tarball; check again instead of rerunning. Then confirm `origin/master` has the same tree as `origin/develop`.

## 4. GitHub release notes

The workflow fills the release with a generated list of pull requests. Put the changelog entries above that list, so the release reads like `CHANGELOG.md`:

```bash
awk '/^## \[<version>\]/{p=1;next} /^## \[/{p=0} p' CHANGELOG.md > /tmp/notes.md
gh release view v<version> --json body -q .body >> /tmp/notes.md
gh release edit v<version> --notes-file /tmp/notes.md
```

## 5. Docs-site changelog

The docs site is the repository `geoman-io/leaflet-geoman-docs`, served at https://geoman.io/docs/leaflet. Vercel deploys its `master` branch.

1. In `docs/changelog/free.md`, add the `CHANGELOG.md` section for the version directly under the front matter, unchanged, newest version first.
2. Compare the page with `CHANGELOG.md` and add every released version the page is missing, not only the new one.
3. Set the version in the install commands of `docs/getting-started/free-version.md` to `^<version>`.
4. Document new options, methods or events on their own docs pages in the same pull request.
5. Open the pull request against `master`. Merging it publishes the site, so it needs the same approval as any production deploy.

When the release also ships in Leaflet-Geoman Pro, the same pull request can carry the Pro entry in `docs/changelog/pro.md`; the Pro repository's release skill gives that page's format.

## When the workflow fails

- The `release` environment accepts only `v*.*.*` tags, so a run always uses the workflow file of the tagged commit. A rerun (`gh run rerun <run id> --failed`) helps only when the failure was temporary, such as an npm outage.
- When the workflow file or the package needs a fix, fix it on the release branch and release the next patch version. Never move, delete or push a tag a second time: a version that reached npm cannot be replaced, and the tag is what users and the GitHub release point to.
- Say exactly which step failed and what already exists (GitHub release, npm version, `master` merge) before proposing the next step.
