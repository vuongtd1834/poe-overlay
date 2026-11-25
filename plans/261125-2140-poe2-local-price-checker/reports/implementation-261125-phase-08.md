# Phase 08 report: React UI + i18n (EN/VI)
Status: completed (not committed). pnpm lint/typecheck/test(194)/build + cargo check green. `cargo build`/tauri build not run (command blocked by hook); cargo check only. No src-tauri changes.

## Files (src/)
- app.tsx, main.tsx, app.test.tsx (App integration, fake bridge, real parser/builder)
- ui/: tauri-bridge.ts (adapter, real @tauri-apps/api), bridge-context.tsx, tauri-contract-types.ts, app-state-reducer.ts, use-app-controller.ts, use-trade-search.ts, rate-limit-countdown.ts, ui-error.ts, format-helpers.ts, price-panel, currency-amount, filter-panel, filter-stat-row, listing-table, rate-limit-badge, pause-toggle, settings-dialog, parse-error-view, parse-error-boundary, error-banner (.tsx), app.css
- ui/__tests__/: fake-bridge.ts, rate-limit-badge, listing-table, misc-ui (.test.tsx)
- i18n/: en.json, vi.json, i18n-key-parity.test.ts
Tests added: 26 (parity 3, countdown 3, listing 6 incl. formatter, currency/reducer/error 6, App 9 incl. 2-commands-only search, load-more = 1 fetch of next 10 ids, untick stat removes id from query, aggregator null, pause, lock disables Search, language save).

## Behaviour
- Boot: initGameData (fetch public/data/en), get_settings, get_paused, leagues_list; empty league auto-set to first league + saved. Listeners: item-copied, watcher-state, rate-limit-state.
- item-copied -> parseItem -> routePriceSource -> preset; seq counter drops stale price/search results; "request superseded" Network error ignored silently.
- trade/both: FilterPanel pre-ticked, no request until Search (search + fetch first 10). aggregator: price_lookup; null -> "No aggregator price" + Search trade (reveals filters). Stale label, ex/div dual display.
- No seller names. Default status securable (preset default). Errors: 400 message, network retry, rate-limited, 0-results hint, parse error + copy raw, unknownModifiers shown disabled + "unrecognized", wrong_language message.
- save_settings: re-reads settings first and only overrides league/language/ttl/debug, so Rust-owned windowPos/paused are not clobbered.
- trade2 stats/items: bundled ndjson already has trade ids; setTradeData not needed, not called.

## Deviations / notes
- Plan's dirs (tauri-bridge/, state/, components/) replaced by flat src/ui/ per ownership.
- Item-level numeric filters shown: itemLevel, quality, gemLevel, mapTier, areaLevel, stackSize only. No listing-status selector (YAGNI).
- Dev run in browser (`pnpm dev` without Tauri) would fail on invoke; GUI not launched.
- i18next prints Locize promo line in test output (harmless).

## Unresolved
1. VI strings need native review.
2. Real GUI/Windows smoke pending (phase 09); capabilities: core:event default is enough for listen, unverified at runtime.
3. Currency lookup key for league: settings.league passed as-is to ninja (trade vs ninja naming unverified).
4. Preset built at parse time with league from settings; changing league later does not rebuild preset (search uses current league arg).
