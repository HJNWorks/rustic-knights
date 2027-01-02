# Branching workflow

Rustic Knights uses Git Flow with `main` as production and `develop` as integration. Numbered `release/*` branches are not used. Merging `develop` into `main` is the release. [semantic-release](versioning.md) then tags `vX.Y.Z` from conventional commits.

Remote: `https://github.com/HJNWorks/rustic-knights.git`

```
feature/*  -->  develop  --PR-->  main  -->  GitHub Release (tag)
hotfix/*   -->  main  -->  develop
```

## Branches

| Branch | Role |
|--------|------|
| `main` | Production. Merge only from `develop` or `hotfix/*`. CI runs lint, typecheck, build, cargo-check, then semantic-release |
| `develop` | Integration. All feature work lands here. CI runs lint, typecheck, build, cargo-check. No publish |
| `feature/<short-name>` | From `develop`. Open a PR back to `develop` |
| `hotfix/<short-name>` | From `main`. PR into `main`, then merge `main` into `develop` |

Do not commit directly to `main` or `develop` when a PR is the normal path. Do not force-push either branch.

## Feature work

```
git checkout develop
git pull
git checkout -b feature/short-name
```

Open a pull request targeting `develop`. Use the template in `.github/PULL_REQUEST_TEMPLATE.md`.

## Release

1. Open a PR from `develop` to `main`.
2. After merge, the `release` job on `main` runs semantic-release.
3. Merge `main` back into `develop` if the release commit (changelog / version bump) is not already there.

## Hotfix

```
git checkout main
git pull
git checkout -b hotfix/short-name
```

PR into `main`. After the release job, merge `main` into `develop`.

## CI

Workflow: `.github/workflows/ci.yml`

- Triggers: push and pull request to `main` and `develop`
- `lint-and-build`: Node from `.node-version` (24), `npm ci`, `npm audit --audit-level=high`, lint, typecheck, build
- `cargo-check`: stable Rust, `Swatinem/rust-cache`, `cargo check` and `cargo test` on `backend/` (no libtorch)
- `release`: only on push to `main`, after both jobs pass. Runs semantic-release 26 on Node 26 through `npx` with pinned versions; semantic-release is not in `package.json`

Dependabot (`.github/dependabot.yml`) opens weekly update PRs for npm, cargo and GitHub Actions, with minor and patch updates grouped.

GitHub branch protection (require PRs on `main` and `develop`) is set in the repository settings UI, not in this repo.

See also [commits.md](commits.md) and [versioning.md](versioning.md).
