# Fix report: MVP code-review findings (2026-11-25)

Verified green: pnpm lint, typecheck, test (248 TS, was 194), anti-ban script, cargo fmt --check, clippy -D warnings, cargo test (89 Rust), cargo build.

| ID | Fix | Tests |
|---|---|---|
| C1 | TS `onRateLimitState` takes `RateLimitState[]`; new reducer action `limits` replaces map; non-array payload ignored; badge wrapped in `RenderErrorBoundary`; fake bridge emits arrays | Rust `snapshot_serializes_as_json_array...`; TS regression: empty/array/malformed payloads, reducer replace |
| H1 | `search()` returns early w/o league; Search disabled + "Pick a league first"; Rust `search` rejects blank league before limiter | TS no-league test; Rust `empty_league_rejected_without_touching_limiter_or_network` |
| H2 | `GateError::Throttled`, cap `MAX_GATE_WAIT_MS=4000` -> `AppError::RateLimited{secs}`; ErrorBanner live countdown, manual Retry only at 0 | Rust `gate_refuses_waits_longer_than_cap`; TS countdown 3s->2s, one call |
| M1 | `Clock::mono_ms` (Instant). Buckets run on monotonic ms; epoch only converted at lock persist/load. `MockClock::set_wall_offset_ms` | Rust wall-step-back test, persisted-lock epoch test |
| M2 | `SettingsStore` (Arc, Mutex) is only writer: `update(|s|)`; `save_settings` merges UI-editable fields, returns persisted settings; set_paused + window-move use it; unique tmp names; TS no longer re-reads/overwrites | Rust concurrent update test, merge test, fs_atomic concurrent writers; TS first-run save test |
| M3 | One debounce worker thread + mpsc channel (`debounce_latest`), flushes on disconnect | Rust burst-collapse test |
| M4 | `leagues_list(force)`; empty list never cached; fetch error -> stale (memory/disk) fallback, 429 still surfaces; Reload sends force=true | Rust force/empty/stale tests; TS reload test |
| M5 | `PoeNinjaProvider::set_ttl_min` (AtomicU64) called on save; `logging_setup::apply_debug` live; TTL clamped 5..1440 in Rust (store load/merge, provider) and UI | Rust TTL live/clamp tests, settings clamp tests |
| M6 | `price-overview-key-refiner.ts`: name-based keys Essence/Delirium/Abyss/Expedition/Breach/Idol/Rune + Breachstone. Gem/Unique unchanged | 16 router cases + test that parses Rust map and asserts every emitted key exists |
| L1/L2 | poison-safe locks; `eprintln!` -> `log::warn!` | - |
| L3 | `fs_atomic::write_atomic/write_json_atomic` used by settings, locks, price cache, leagues; TS `finiteNumber` shared | fs_atomic tests |
| L4 | `AppError::Io` (+TS type, ui-error, banner, en/vi i18n) for data dir + settings save | Rust shape test, TS mapping test |
| L5 | removed `stableStringify` from public index, `should_emit` paused param (+test), `WatcherHandle: Default`, stale comments | - |
| L7 | `ultimatum_hint` kept (live-verified). Allow-list test over all fixtures (default + all-enabled presets) | `trade-filter-id-allowlist.test.ts` (28) |
| L8 | `FilterMinInput`: clearing min -> filter dropped (unticked), typing re-enables | TS L8 test (ilvl absent after clear) |
| L9 | 429 handled before reading body | Rust bare-429 test (body-read-error path not reproducible with wiremock) |

## Not fixed / notes
- L6 (single-flight identical calls): optional, UI-mitigated; skipped.
- Review unresolved Qs 1-4 untouched (ninja league naming, misc/req id verification, dev CSP, "Update data" button).
- Name regexes in the refiner (Abyss bones, Expedition artifacts, Breach catalysts) derive from items.ndjson names; poe.ninja overview membership for these is unverified live. Misrouted -> "no aggregator price", not an error.
- Throttle is shown from the error (not a lock), so Search is not disabled during the countdown; banner shows the wait.
- `leagues_list`/`save_settings` signatures changed (force arg, returns Settings); TS bridge + fake updated.
