# Releases

Releases are fully automated with [release-please](https://github.com/googleapis/release-please).

## Conventional commits

Commit messages (or squash-merge PR titles) must follow
[Conventional Commits](https://www.conventionalcommits.org/):

| Prefix | Effect |
| --- | --- |
| `feat: …` | new minor version, listed under *Features* |
| `fix: …` | new patch version, listed under *Bug Fixes* |
| `perf: …` / `deps: …` / `docs: …` | patch version, own changelog section |
| `feat!: …` or `BREAKING CHANGE:` footer | new major version |
| `chore:`, `ci:`, `refactor:`, `test:` | no release on their own |

Dependabot is configured to use `deps:` (Python, Docker) and `ci:` (GitHub Actions).

## Flow

1. Merging to `main` makes release-please open or update a **release PR** with the next
   version and the generated `CHANGELOG.md`.
2. Merging that release PR creates the Git tag and GitHub release.
3. The same workflow then builds and pushes the multi-arch image to
   `ghcr.io/christianwgd/dartboard` with tags `X.Y.Z`, `X.Y`, `X` and `latest`.

Every push to `main` additionally publishes the `edge` tag.
