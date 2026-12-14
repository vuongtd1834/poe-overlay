# Codebase Summary

Last updated: 2026-12-14. Built from a direct file inventory (repomix compaction not generated in this pass). Test counts: 281 TS (Vitest), 104 Rust (cargo test).

## Top level

| Path                              | Purpose                                                                           |
| --------------------------------- | --------------------------------------------------------------------------------- |
| `src/`                            | React + TypeScript frontend (see below)                                           |
| `src-tauri/`                      | Rust backend, Tauri config, capabilities, icons, integration tests                |
| `public/data/en/`                 | `items.ndjson`, `stats.ndjson` (EE2 game data, read at runtime)                   |
| `scripts/check-anti-ban-rules.sh` | Static anti-ban guard (CI)                                                        |
| `.github/workflows/`              | `ci.yml` (ubuntu, every push/PR), `release-windows.yml` (tag `v*`, draft release) |
| `docs/`                           | This documentation set                                                            |
| `plans/`                          | Spec, implementation plans, phase and review reports                              |
| `NOTICE`, `LICENSE`               | MIT + Exiled-Exchange-2 attribution                                               |

## Frontend (`src/`)

| Path                  | Purpose                                                                                                                                                                                        |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.tsx`, `app.tsx` | Entry, App wiring                                                                                                                                                                              |
| `parser/`             | EE2-ported item parser (`parseItem`), mod/stat parsing, `stat-group-resolver.ts` (PoE2 1.0 stat groups), `__fixtures__/` real item copies, snapshot tests                                      |
| `trade-query/`        | Query builder, preset and stat/property filters, `price-source-router.ts`, `price-overview-key-refiner.ts`, trade2 id allow-list test                                                          |
| `ui/`                 | Components (`error-banner`, `rate-limit-badge`, `filter-min-input`, `settings-dialog`, ...), `app-state-reducer.ts`, `use-app-controller.ts`, `tauri-bridge.ts`, `ui/__tests__/` (fake bridge) |
| `i18n/`               | i18next init, `en.json` / `vi.json`, key-parity test                                                                                                                                           |
| `assets/data/`        | Client strings and game-data loaders/registries, `stat-group-interfaces.ts` (`StatGroup`, `statsOf`, `statMatches`)                                                                            |

Ported EE2 code is de-Vue'd. `no-vue-imports` test and CI grep enforce no Vue imports.

## Backend (`src-tauri/src/`)

| Path                | Purpose                                                                                                                                                                                         |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `main.rs`, `lib.rs` | Entry, Tauri builder, managed state, `generate_handler!` list                                                                                                                                   |
| `app_error.rs`      | `AppError` (`rate_limited`, `network`, `upstream`, `io`, `parse`)                                                                                                                               |
| `app_paths.rs`      | Single resolver for app data dir                                                                                                                                                                |
| `fs_atomic.rs`      | Atomic file writes (unique tmp + rename)                                                                                                                                                        |
| `http_client.rs`    | Shared `reqwest` client, UA, `log_outbound_request`                                                                                                                                             |
| `logging_setup.rs`  | `app.log` with 5 MB x 3 rotation, live debug toggle                                                                                                                                             |
| `clipboard/`        | Watcher, `should_emit` decision                                                                                                                                                                 |
| `settings/`         | `settings_model.rs` (types, TTL clamp), `settings_store.rs` (single writer, recovery)                                                                                                           |
| `mouse_copy/`       | Opt-in mouse side-button copy (Windows `WH_MOUSE_LL` hook, `SendInput`); `mod.rs` controller, `windows_mouse_hook.rs` (hook + PoE2 foreground check), `copy_chord_sender.rs` (SendInput thread) |
| `window/`           | Monitor pick, placement, debounced position save                                                                                                                                                |
| `rate_limit/`       | Limiter, policy buckets, header parser, async gate, lock persistence, clock, state event                                                                                                        |
| `trade/`            | `TradeClient`, search/fetch/leagues, result cache, response types, error mapper                                                                                                                 |
| `price/`            | Provider trait, poe.ninja provider and types, disk cache, overview category map                                                                                                                 |
| `commands/`         | `trade_commands`, `price_commands`, `settings_commands`, `watcher_commands`, `browser_commands`                                                                                                 |

## Rust integration tests (`src-tauri/tests/`)

| File                                    | Covers                                                                                                               |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `rate_limiter_tests.rs`                 | Sliding window, persisted lock, gate wait/cancel/cap (`Throttled`), `RateLimitState[]` JSON, wall-clock step-back    |
| `trade_client_wiremock_tests.rs`        | 429 lock, empty `league` rejected before limiter, leagues cache, `force` reload, stale fallback, bare 429            |
| `price_provider_wiremock.rs`            | poe.ninja provider: lookup, fresh cache, disk cache, stale on 500/bad JSON, single-flight, live TTL change (clamped) |
| `fixtures/ninja/currency-overview.json` | Live poe.ninja overview sample                                                                                       |

## Commands

```bash
pnpm install
pnpm tauri dev
pnpm lint && pnpm typecheck && pnpm test
pnpm build
scripts/check-anti-ban-rules.sh
cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test
```

See [deployment-guide.md](./deployment-guide.md) for CI and release steps and [system-architecture.md](./system-architecture.md) for runtime design.
