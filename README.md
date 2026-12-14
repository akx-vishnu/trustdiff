# TrustDiff

[![CI](https://github.com/akx-vishnu/trustdiff/actions/workflows/ci.yml/badge.svg)](https://github.com/akx-vishnu/trustdiff/actions/workflows/ci.yml)

**What does this lockfile change ask you to trust?** Paste `package-lock.json` from before and after a pull request. TrustDiff checks every added or changed package and tells you whether to merge, read first, hold, or stop.

**Live:** https://trustdiff.vercel.app

![TrustDiff result for the example pull request](docs/result.png)


## What it checks

| Signal | Source |
|---|---|
| Version listed as malicious, or with known advisories | [OSV](https://osv.dev) |
| Version unpublished from npm, or package replaced by a security placeholder | npm registry |
| First release by a publisher who never published this package before | npm registry |
| Build provenance present on the previous release and missing now | npm registry |
| Release younger than your cooldown, or the first one after more than a year of silence | npm registry |
| New install script, downgrade, major jump, license change | lockfile |
| Same version with a different integrity hash or URL, download from outside the registry | lockfile |

It also gives you the cooldown settings for npm and pnpm, and a Markdown report to paste into the pull request.

## Privacy

There is no backend. Your lockfiles are read in the browser. Only package names and versions are sent, to `registry.npmjs.org` and `api.osv.dev`. Private package names are included in those requests.

## Limits

- npm `package-lock.json`, lockfileVersion 2 or 3. No pnpm or Yarn lockfiles yet.
- It reads metadata, not code. A package with nothing flagged can still be malicious.
- The registry is queried for up to 300 changed packages per run. All changes are still checked against OSV.
- When a lookup fails, the result says so and is never marked as clear.

## Architecture

```mermaid
flowchart LR
  A[before and after lockfiles] --> P[parseLockfile]
  P --> D[diffLocks]
  D --> R[registry facts]
  D --> O[OSV batch query]
  R --> N[analyze: rules per package]
  O --> N
  N --> V[verdict]
  V --> UI[React UI and Markdown report]
```

Everything under `src/core` is plain TypeScript with no React, and the network is injected, so the rules are unit tested without it.

## Stack

React, TypeScript (strict), Vite, Vitest, oxlint, GitHub Actions, Vercel.

## Run locally

```bash
git clone https://github.com/akx-vishnu/trustdiff.git
cd trustdiff
npm install
npm run dev      # http://localhost:5207
npm test
```

## License

MIT. Built by [Akshaj V Nair](https://akshajvnair.vercel.app).

[![GitHub: akx-vishnu](https://img.shields.io/badge/GitHub-akx--vishnu-181717?logo=github)](https://github.com/akx-vishnu)
