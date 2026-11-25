# Phase 08 — React UI (PricePanel, FilterPanel, ListingTable, RateLimitBadge, PauseToggle, Settings) + i18n EN/VI

## Context Links
- Spec §2 stories, §6 flow, §7 contracts, §9 UI-facing errors, §12 success criteria
- Phases 03 (trade cmds), 04 (parseItem), 05 (filters/query), 06 (price_lookup), 07 (settings/watcher)

## Overview
- Priority: P1 | Status: completed | Effort: 12h
- Single-window React UI wiring events/commands; typed Tauri bridge; reducer-based state; EN/VI labels; key-parity test.

## Key Insights
- Plain React state (useReducer + context) is enough — no Redux/Zustand (YAGNI).
- Typed bridge wraps `invoke`/`listen` so components never call raw Tauri APIs (DRY, testable via mock bridge).
- Newer item copied -> cancel pending search (abort token / ignore stale response by request seq).
- Currency display: auto primary unit (divine if >= 1 div else exalted), show both.

## Requirements
- Functional:
  - On `item-copied`: parseItem -> route: aggregator -> PricePanel (+ "Search trade" btn); trade -> FilterPanel pre-ticked, no request until Search.
  - Search -> buildTradeQuery -> `trade_search` -> `trade_fetch(first10)` -> ListingTable (price, amount, listed time) + total; "Load 10 more".
  - RateLimitBadge: per-policy used/max, countdown when blocked; disables Search.
  - PauseToggle -> `set_paused`; reflects `watcher-state`.
  - Settings: league (from `leagues_list`), language EN/VI, ninja TTL, debug; save via `save_settings`; show recovered-settings notice.
  - Errors per spec §9: Ctrl+C hint, unrecognized mods disabled+label, non-EN, parse error boundary + copy-raw btn, 0 results hint, 400 message, network retry btn (manual), stale price label.
- Non-functional: all labels via `t()`; components <200 LOC; no remote assets.

## Architecture
```
src/
  app.tsx                         // layout + providers
  tauri-bridge/
    tauri-commands.ts             // typed invoke wrappers
    tauri-events.ts               // typed listen wrappers
    tauri-contract-types.ts       // TradeQuery, Listing, PriceEntry, Settings, AppError, events
  state/
    app-state-reducer.ts          // item, route, filters, results, limits, paused
    app-state-context.tsx
    use-item-copied-listener.ts   // parse + route + cancel stale search
    use-trade-search.ts           // search/fetch/load-more w/ request seq
  components/
    price-panel.tsx
    filter-panel.tsx, filter-stat-row.tsx
    listing-table.tsx
    rate-limit-badge.tsx
    pause-toggle.tsx
    settings-dialog.tsx
    parse-error-boundary.tsx
    currency-amount.tsx           // ex/div dual display
  i18n/en.json, vi.json, i18n-init.ts
  __tests__/i18n-key-parity.test.ts, app-state-reducer.test.ts, currency-amount.test.tsx, use-trade-search.test.ts
```

## Related Code Files
Create: above. Modify: `src/main.tsx`, `src/app.tsx`, `src/i18n/*`.

## Implementation Steps
1. Contract types mirroring spec §7 (camelCase, AppError union).
2. Bridge wrappers + mock bridge for tests.
3. Reducer + context; tests for transitions (new item resets results, blocked state disables search).
4. Item listener hook: parseItem (data loaded at startup), router, stale-cancel via seq.
5. Components; minimal CSS (single stylesheet, dark theme), no UI lib.
6. i18n: all keys in en.json + vi.json; parity test (same key set, no empty values); language switch persists to settings.
7. Error UI per spec §9.
8. Manual dev run against wiremock-free real app only in phase 09 smoke (no automated real calls).

## Todo List
- [x] contract types + bridge + mock
- [x] reducer/context + tests
- [x] item-copied listener + router
- [x] trade search hook (seq cancel, load more)
- [x] PricePanel + CurrencyAmount
- [x] FilterPanel + stat rows
- [x] ListingTable
- [x] RateLimitBadge countdown
- [x] PauseToggle
- [x] Settings dialog + leagues
- [x] error boundary + error states
- [x] EN/VI strings + parity test
- [ ] VI strings native review (user)
- [ ] "Update data" button for trade2 data (spec §8.7) — not implemented; confirm MVP vs post-MVP
- [ ] Runtime GUI check (dev app run; 2-command search verified only by fake-bridge tests) — Windows smoke

## Success Criteria
- Vitest green incl. parity; typecheck clean; dev app shows price for currency fixture, filter panel for rare, Search sends exactly 2 commands-backed requests (verified via Rust logs/wiremock in dev build flag).

## Risk Assessment
- Parser data load latency on startup -> show loading state; parse queued until ready.
- VI translations quality -> user reviews strings.

## Security Considerations
- Render item text as text (no dangerouslySetInnerHTML).
- Frontend has no HTTP capability; all network via commands.

## Next Steps
- Phase 09 Windows build + smoke.

## Implementation Notes (completed 2026-11-25; updated 2026-11-26)
- Flat `src/ui/` (not tauri-bridge/state/components dirs). Tests: 258 total repo-wide green.
- Post-review: `rate-limit-state` payload is array (C1); Search disabled without league (H1); FilterMinInput resync (L-N2); SettingsDialog draft league (L-N7); RenderErrorBoundary around badge.
- Currency league key: poe.ninja league == trade2 id (verified 2026-11-26).
- Not done: "Update data" button; Windows GUI run.
