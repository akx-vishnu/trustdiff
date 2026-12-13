# TrustDiff devlog

## 2026-12-13: built and shipped

**What was built:** a browser app that diffs two npm lockfiles and checks each added or changed package against the npm registry and OSV (malware, removed releases, new publisher, lost provenance, install scripts, cooldown, dormancy, swapped contents), with a verdict, a Markdown report and cooldown settings. React, strict TypeScript, Vite.

**Why this idea:** npm supply-chain compromises made lockfile review a real job, and package managers added release cooldowns. Command-line age checkers exist; a no-install view of what a change asks you to trust, with publisher and provenance comparison, is the gap.

**Idea scores (out of 10: demand, gap, one-run feasibility, portfolio value, shareability; average):**

| Idea | Score |
|---|---|
| TrustDiff (lockfile trust review) | 8.6 |
| Prompt cache break finder | 7.4 (several command-line tools already) |
| MCP Context Budget | 7.0 |
| Slopsquat Check | 6.8 |
| Webhook Replay Desk | 6.4 |

**Key decision:** an unpublished version cannot be asked who published it, so "published in `time`, missing from `versions`" is treated as its own critical signal. A failed lookup is never reported as clear.

**Found by using it:** on its own lockfile the result is "Hold" (156 packages, many releases under 7 days old, several first releases by a new account). The first limit of 150 registry lookups left 6 packages out, so it was raised to 300.

lesson: run the tool on your own project before shipping; it found the limit that the unit tests could not.

**Tests:** 27. Live checks with headless Edge: main flow, bad input, console, 375px width. No local preview run (starting it was declined).

**Screenshots:** marketing\slide-1.png to slide-10.png, docs\result.png
