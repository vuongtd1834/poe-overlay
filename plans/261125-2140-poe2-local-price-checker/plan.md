---
title: "PoE2 Local Price Checker (Tauri 2 + React)"
description: "Local low-ban-risk PoE2 price checker: clipboard watch, hybrid poe.ninja + anonymous trade2, Rust rate-limiter, EN/VI UI."
status: in-progress
priority: P2
effort: 63h
branch: main
tags: [feature, backend, frontend, api, infra, critical]
created: 2026-11-25
---

# PoE2 Local Price Checker

## Overview
Tauri 2 app (Rust backend + React/TS frontend). Watches clipboard for `Item Class:` text, parses with TS parser ported from EE2 (MIT), prices currency-class items via cached poe.ninja overviews, rare/magic/waystone/jewel via anonymous trade2 with manual Search. All GGG HTTP in Rust behind header-driven limiter (70% margin, persisted penalty lock, no auto-retry). Window prefers non-primary monitor.

Spec (source of truth): [brainstorm spec](../reports/brainstorm-261125-2140-poe2-local-price-checker-spec.md)

## Phases

| # | Phase | Status | Effort | Link |
|---|-------|--------|--------|------|
| 1 | Scaffold Tauri2+React+TS+Vitest+i18n+CI | Completed | 4h | [phase-01](./phase-01-scaffold-tauri-react-ci.md) |
| 2 | Rust rate-limiter + header parsing | Completed | 6h | [phase-02](./phase-02-rust-rate-limiter.md) |
| 3 | Rust trade-client + CSP lock-down | Completed | 6h | [phase-03](./phase-03-rust-trade-client.md) |
| 4 | Port EE2 parser + data + fixtures | Completed | 12h | [phase-04](./phase-04-port-ee2-parser-and-data.md) |
| 5 | Port query-builder / filters | Completed (format cross-check open) | 8h | [phase-05](./phase-05-port-query-builder-filters.md) |
| 6 | Rust price-provider (poe.ninja) | Completed (unique/gem deferred) | 5h | [phase-06](./phase-06-rust-price-provider-poe-ninja.md) |
| 7 | Clipboard watcher, settings, window placement | Completed (GUI run pending) | 6h | [phase-07](./phase-07-clipboard-settings-window-placement.md) |
| 8 | React UI + i18n EN/VI | Completed (GUI + VI review pending) | 12h | [phase-08](./phase-08-react-ui-and-i18n.md) |
| 9 | Windows build CI + smoke checklist + docs | Completed (Windows smoke + release dry-run pending) | 4h | [phase-09](./phase-09-windows-ci-smoke-docs.md) |

## Dependency Graph
- 01 -> all; 02 -> 03; 04 -> 05; 03, 05, 06, 07 -> 08; 08 -> 09

## Hard Anti-Ban Rules (every phase)
1. No input hooks / SendInput / process or Client.txt reads / admin.
2. GGG HTTP only in Rust via limiter; webview CSP + capabilities deny pathofexile.com.
3. No POESESSID anywhere. UA `poe-filter-local/<version>`.
4. No 429 auto-retry, no preload trade calls, 1 click <= 2 GGG requests.
5. Automated tests never hit real GGG/poe.ninja.

## Defaults for Spec Open Questions
- App `poe-filter-local`; poe2scout trait slot only; rare pre-tick = EE2 defaults; currency shows auto ex/div, both.
- Fixtures: EE2 fixtures + user in-game copies; listing table no seller names; release = draft GitHub Release, unsigned.

## Key External Deps
- EE2 (MIT, commit cca30662) parser/filters/data; Rust: tauri 2, reqwest (rustls), tokio, serde, wiremock (dev), arboard. npm: react, react-i18next, vitest.

## Post-review Fixes (2026-11-25/26)
- Review + re-review findings fixed (C1, H1-2, M1-6, L1-9, M-N1, L-N1..7). Reports: `reports/fix-261125-review-findings.md`, `reports/fix-261126-re-review-findings.md`.
- Green: pnpm test 258, cargo test 94, lint/typecheck/clippy/fmt/anti-ban, cargo build.
- Live 2026-11-26: poe.ninja overviews for 12 types (incl. Runes, SoulCores) return 200; trade2 leagues + filter ids verified; poe.ninja league names == trade2 ids.

## Remaining
MVP close (blocking):
- [ ] Windows manual smoke per phase-09 checklist; record results in changelog (user)
- [ ] Release workflow dry run on `v*` tag (never run)
- [ ] VI strings native review (user)
- [ ] Replace 32px placeholder icon with 1024px art

Post-MVP / deferred:
- Unique + gem aggregator (deferred by user)
- "Update data" button (spec §8.7), scope unconfirmed
- Pseudo stats (EE2 `filters/pseudo/`); pseudo totals stubbed
- Browser query-format cross-check (phase-05 step 7)
- poe2scout provider, data-update automation, code signing, Linux/Mac release, overlay/hotkeys, bulk exchange, price history
Out of MVP scope also: EE2 dataParser pipeline.
