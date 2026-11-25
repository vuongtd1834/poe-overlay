# Code Review: PoE2 Local Price Checker MVP (greenfield, uncommitted)

Date: 2026-11-25 | Reviewer: code-reviewer | Mode: report-only

## Scope
- Rust: src-tauri/src/** (rate_limit, trade, price, clipboard, settings, window, http_client, commands, lib.rs), tauri.conf.json, capabilities
- TS: src/app.tsx, src/ui/**, src/trade-query/** (query vs trade2), src/parser/** (skim)
- Checks: `pnpm test` 194/194 pass (13 files); `cargo test` 47 unit + 26 integration pass; `cargo clippy --all-targets` 0 warnings; `tsc --noEmit` clean; `eslint src` clean.

## Overall
Rust core is careful and well tested: limiter is header-driven with 70% floor, `-State` resync, persisted penalty lock, no retry path, no cookies, honest UA, URL-stripped transport errors. CSP blocks webview network to GGG/ninja. Clipboard watcher has no hooks and drops non-item text. One contract bug breaks the real app at startup, though: Rust emits an array and the UI expects a single object. Tests miss it because the fake bridge emits single objects.

**Score: 7/10.** Should be 8.5 once C1 is fixed.

Counts: Critical 1 | High 2 | Medium 6 | Low 9

---

## Critical

### C1. `rate-limit-state` payload shape mismatch crashes the whole UI at startup
- Rust: `src-tauri/src/commands/trade_commands.rs:41-46` emits `limiter().snapshot()`, a **`Vec<RateLimitState>`**.
- TS: `src/ui/tauri-bridge.ts:47` types the payload as a single `RateLimitState`. `src/ui/use-app-controller.ts:98` dispatches it as one. `src/ui/app-state-reducer.ts:127` stores `limits[action.state.key]`, so the key is `"undefined"` and the value is an array.
- How it fails: `leagues_list` runs on every startup (`use-app-controller.ts:110`). It always calls `emit_state`, even on a cache hit, and even when it sends `[]`. `RateLimitBadge.busiest` (`src/ui/rate-limit-badge.tsx:13-14`) then does `for (const w of s.windows)` with `s` being an array. `s.windows` is undefined, so it throws "undefined is not iterable" during render. The badge sits outside `RenderErrorBoundary`, so React unmounts the root and the window goes blank right after launch. The lock countdown would never work anyway: `remainingLockSecs` reads `lockedForSecs` off an array, so the Search button is never disabled while locked. The backend gate still refuses to send, so there is no ban risk. But the core UX is broken.
- Why tests miss it: `src/ui/__tests__/fake-bridge.ts:49` emits single objects. No contract test pins the Rust event shape.
- Fix (pick one):
  - TS: `onRateLimitState(cb: (list: RateLimitState[]) => void)`, plus a reducer action `limits` that replaces the map with `Object.fromEntries(list.map(s => [s.key, s]))`. This is better because it also drops buckets that are gone.
  - Rust: emit one event per `RateLimitState`.
  - Either way, add a Rust test asserting `serde_json::to_value(snapshot)` is an array. Update the fake bridge to emit arrays.
  - Defensive: wrap the topbar in an error boundary too.

## High

### H1. Search allowed with empty league: wasted GGG request
- `src/ui/use-trade-search.ts:31-41` only checks that `settings` exists. On first run, if `leagues_list` failed (offline, locked, GGG down), `settings.league === ""`. Trade-routed items still show the FilterPanel (`use-app-controller.ts:56-58` returns early only for price), and Search sends `POST /api/trade2/search/poe2/` (empty segment). That burns a search-policy slot for a guaranteed 404.
- Fix: in `search()`, return early when `!settings.league`, and disable the Search button (`filter-panel.tsx:88`) when there is no league. Optionally reject an empty league in Rust `TradeClient::search`.

### H2. Gate can silently hang a command for minutes (no wait cap)
- `src-tauri/src/rate_limit/async_gate.rs:58` sleeps for any `Decision::Wait(ms)`. Once real limits are learned (GGG search windows include e.g. `…:60:…`/`…:300:…`) and the server-side `used` is padded from browser activity, the wait can be tens of seconds or more. The UI shows "Searching…" with the Search button disabled, gives no countdown, and offers no cancel. It is not a ban risk, but users will think the app froze and may spam-copy.
- Fix: if `ms` exceeds a threshold (e.g. 3-5 s), return `GateError::Locked`-like `RateLimited{retry_after_secs: ceil(ms/1000)}` instead of sleeping (no request sent, no retry). Or emit the snapshot so the badge shows the wait. Keep short waits (e.g. the 2 s default) as sleeps.

## Medium

### M1. Sliding window uses wall clock: clock regressions can break the window math
- `policy_bucket.rs:68-95` assumes `stamps` is time-sorted: the in-window set is taken as the suffix (`first = len - count`, `stamps[first + count - max]`). `SystemClock` (`clock.rs:12`) is wall time, so NTP or a manual clock change can make the stamps unsorted. Example: stamp 1000 s, clock steps back, stamp 500 s, clock returns to 1005 s. With max=1 the in-window count is 1, but the expiry is computed from the 500 s stamp, so wait=0 and the call is **Allowed** while the window is full. A pure backward step instead over-waits (up to the jump size, which ties in with H2).
- Fix: use `Instant` (monotonic) for window stamps, and keep epoch ms only for the persisted `lock_until_ms`. Or keep stamps sorted, or compute the expiry as the k-th smallest in-window stamp.

### M2. Settings file has 3 unsynchronised writers (lost updates + tmp-file collision)
- Writers: `commands/settings_commands.rs:13` (`save_settings`), `commands/watcher_commands.rs:16-19` (load-modify-save `paused`), and `window/window_placement.rs:54-56` (load-modify-save `window_pos` on a background thread).
- All three write the same `settings.json.tmp` (`settings_store.rs:39`). Two concurrent writes can interleave, and the second `rename` fails with ENOENT, so the UI shows "save failed" or a pause change is silently lost. Load-modify-save races can revert the league or language: the window thread loads, the UI saves the league, and the window thread then saves the old league.
- `loadLeagues` (`use-app-controller.ts:77-80`) also saves the startup snapshot unmerged, which can clobber `windowPos`/`paused`. `saveSettings` merges correctly, but this path does not.
- Fix: put a single `SettingsStore { dir, lock: Mutex<()> }` in Tauri state and do every read-modify-write under the lock. Add a per-field `update(|s| …)` API. Use a unique tmp name per write.

### M3. Window `Moved` spawns one OS thread per event
- `window_placement.rs:49`: a drag emits dozens of `Moved` events per second, and each one spawns a thread that sleeps 1 s. Expect about 60 short-lived threads per second while dragging.
- Fix: use one long-lived debounce thread or tokio task fed by a channel or `AtomicU64` ticket. Or save on `WindowEvent::CloseRequested`/`Destroyed` and when the move ends.

### M4. "Reload leagues" never reloads; an empty result is cached for 24 h
- `trade/trade_leagues.rs:26-42` always returns the fresh memory/disk cache. The Settings "Reload leagues" button (`settings-dialog.tsx:57`) calls the same `leagues_list`, so it is a no-op while the cache is fresh. If GGG returns an empty or filtered-out list (realm change, maintenance), `[]` is persisted for 24 h, the user cannot pick a league, and H1 then applies.
- Fix: do not cache an empty list. Add a `force: bool` arg (still via the limiter) for the button. On fetch error, fall back to a stale disk copy.

### M5. Settings TTL and debug only take effect after restart
- `lib.rs:24-31`: `PoeNinjaProvider` gets `ninja_ttl_min` once, and `logging_setup::init` reads `debug` once. Changing either in Settings has no effect until restart, and the UI does not say so.
- `ttl_min * 60_000` (`poe_ninja_provider.rs:41`) also overflows for absurd persisted values: it panics in debug and wraps in release. The UI clamps the minimum to 1 but sets no maximum.
- Fix: store the TTL in an `AtomicU64`, update it on `save_settings`, and clamp it (e.g. 1..=1440). Call `log::set_max_level` on save.

### M6. Aggregator routing gap: many fixed-value goods never hit their ninja overview
- `trade-query/price-source-router.ts:30-36` only emits the keys Currency, UncutGem, Fragment, Omen, SoulCore, Rune, plus Gem and Unique. Rust maps Essences, Abyss, Idols, Expedition, Delirium, Breach too (`price/overview_category_map.rs:9-18`), but TS never sends those keys. Essences, catalysts, splinters and similar either look up the Currency overview (and miss) or fall back to trade. "Gem" and "Unique" always return `None`, which is known and documented. The result is "No aggregator price" on items the spec routes to the aggregator.
- Fix: map `craftable.category` values to the Rust keys for the remaining overviews, or have Rust search several overviews for a currency-class item. Add router tests with real item samples (essence, delirium instil, breach splinter).

## Low

- **L1** `window_placement.rs:44,51`: `latest.lock().unwrap()` is in non-test code. Use `unwrap_or_else(|e| e.into_inner())` like the rest of the crate.
- **L2** `eprintln!` goes nowhere on Windows release (`windows_subsystem="windows"`): `trade_commands.rs:44`, `rate_limit/mod.rs:78`, `trade_leagues.rs:76`. Use `log::warn!`. The lock-persist failure in particular should reach the log file.
- **L3** DRY: the atomic tmp+rename write is duplicated 4× (`settings_store.rs:36`, `lock_persistence.rs:18`, `disk_price_cache.rs:44`, `trade_leagues.rs:67`). Extract `fs_atomic::write_json(path, &T)`. The `num` finite-number helper is duplicated in `trade-query-stat-groups.ts:27` and `trade-query-property-filters.ts:35`.
- **L4** `AppError::Parse` is used for IO failures (data dir creation, settings save: `app_paths.rs:20-26`, `settings_commands.rs:14`, `watcher_commands.rs:18`). Consider an `Io` variant so the UI copy is accurate.
- **L5** Dead or stale items:
  - `stableStringify` is exported (`trade-query/index.ts:11`) but unused in prod; Rust canonicalises.
  - The `should_emit(…, paused)` param is always `false` (`clipboard_watcher.rs:67`).
  - `WatcherHandle: Default` is unused.
  - Stale comments: `app_paths.rs:18` `#[allow(dead_code)]` "consumed by phases…", `commands/mod.rs:1` "(empty)", `lib.rs:1,19`, `trade_leagues.rs:2` "unverified live" (now verified).
- **L6** Concurrent identical `leagues_list` / `trade_search` calls are not single-flighted. If both pass `acquire` they both send. This is UI-mitigated (Search disabled while searching; StrictMode guarded by `alive`), so it is only a theoretical duplicate. Optional fix: a per-key in-flight `tokio::sync::Mutex` in `TradeClient`.
- **L7** `map_filters.filters.ultimatum_hint` (`trade-query-builder.ts:72-74`) is not in the live-verified `map_filters` id list. A non-existent id makes GGG return 400. It is unreachable today (default `disabled: true`, not exposed in the UI). Remove it or verify it before exposing. The misc/req ids (`gem_sockets`, `sanctified`, `fractured_item`, `unidentified_tier`, `req_filters.lvl`) are still unverified against live `/data/filters`.
- **L8** `FilterPanel` numeric `value` uses `Number(e.target.value)` (`filter-panel.tsx:51`), so clearing the input sends `min: 0` (it does not omit the filter). Stat rows handle `""` correctly; make item filters behave the same.
- **L9** In the 429 path of `trade/mod.rs:88-97`, when `Retry-After` is absent the reported secs come from the snapshot, which is fine. But `on_response` runs before `resp.text()`, so a body read error after a 429 is reported as `Network`, not `RateLimited`. Return `RateLimited` before reading the body when `status == 429`.

---

## Anti-ban Compliance (spec §5)

| Rule | Status | Evidence |
|---|---|---|
| No hooks, SendInput, process/memory/Client.txt access, admin | PASS | Only `arboard` polling (`clipboard_watcher.rs`); no winapi/hook crates in Cargo.toml |
| All GGG requests through limiter | PASS | Single `TradeClient::send` (`trade/mod.rs:60`) does gate → send → `on_response`; search/fetch/leagues all use it. Webview CSP `connect-src ipc: http://ipc.localhost`; capabilities core-only (no http/shell/fs plugins); an integration test asserts no remote hosts |
| No 429 auto-retry | PASS | No retry loop anywhere. UI retry button is hidden for `rate_limited`, and a manual retry of a successful search hits the cache (0 search requests + 1 fetch) |
| 1 click ≤ 2 GGG requests | PASS | search + fetch(10); "load more" = 1 fetch. Wiremock test `search_then_fetch_is_exactly_two_requests`. No effect-driven invokes (callbacks have stable deps; StrictMode double-mount guarded by `alive`) |
| No POESESSID | PASS | No cookie feature in reqwest; settings key-set test |
| Identifying UA | PASS | `poe-filter-local/<ver>` (`http_client.rs:6`) |
| Penalty lock persisted + restored | PASS | `lock_persistence.rs` + `RateLimiter::new`; restart test |
| Lock reflected in UI / Search disabled | **FAIL (C1)** | The backend still refuses to send, so no ban risk |

## Rate Limiter Notes
- Header parsing is robust (malformed entries skipped, zero hits/period dropped, HTTP-date `Retry-After` ignored, so it falls back to `restricted` / penalty / 60 s).
- The 70% floor with min 1 is correct. Default is 1 req per 2 s per key.
- `-State` resync pads up to the server `used` and never lowers the local count. Good: it covers browser use on the same IP.
- `restricted>0` on a 200 locks. The lock only extends, never shortens.
- No mutex is held across `.await` (std mutex scopes are sync; the ninja tokio mutex intentionally single-flights). No deadlock paths found.
- Clock: see M1. A forward wall-clock jump shortens a persisted lock (acceptable).

## Clipboard Privacy
PASS. `should_emit` drops non-`Item Class:` and >16 KB text before hashing. Nothing is logged in Rust or TS (no `console.*` in src; Rust logs only overview names and errors). The paused check runs before the clipboard read. Item text lives only in webview memory (`ParseFailure.rawText` for the copy-raw button).

## Positive Observations
- Clean separation of pure logic (`policy_bucket`, `pick_monitor`, `should_emit`, `header_parser`) from Tauri glue. Very testable.
- Lenient serde everywhere for upstream shapes. Corrupt-file recovery for settings, cache and locks.
- `map_transport_error` strips URLs (league/query ids) from errors.
- `disk_price_cache::slug` blocks path traversal (tested).
- Listing type omits account names by design.
- Seq-based stale-response dropping and silent handling of superseded requests in the UI.
- Query builder drops non-finite numbers; equipment/map ids match the live-verified trade2 filter list.

## Recommended Actions (priority order)
1. **C1**: fix the event contract (array), add a Rust shape test, update the fake bridge, add a root error boundary.
2. **H1**: guard Search on an empty league (UI and Rust).
3. **H2**: cap gate sleeps; return `RateLimited{secs}` for long waits.
4. **M2/M3**: single locked SettingsStore and one debounce worker for window moves.
5. **M4**: no caching of empty leagues; a forced reload via the limiter; stale fallback.
6. **M1**: monotonic stamps.
7. **M5/M6**: live TTL/debug apply; extend the aggregator category keys.
8. Low items as cleanup.

## Metrics
- Type coverage: strict TS, tsc clean. Rust clippy clean.
- Tests: 194 TS + 73 Rust, all green. Coverage % not measured.
- Lint issues: 0 (eslint, clippy).
- Files >200 LOC (non-test): `policy_bucket.rs` 231 (about 80 of it tests), `filter-interfaces.ts` 205 (types only). Acceptable.

## Unresolved Questions
1. Is the poe.ninja `league` param identical to the trade2 league `id` for all leagues (e.g. HC/SSF naming)? Not verified.
2. trade2 `misc_filters` / `req_filters` ids used by the builder are not in the live-verified list. Should they be verified against `/api/trade2/data/filters` before release?
3. Dev mode CSP: does Tauri relax `connect-src` for Vite HMR (`ws://localhost:1420`)? It only affects dev, not security.
4. Spec §8.7 calls for a manual "Update data" button for `/api/trade2/data/*`. Not implemented; is it out of MVP scope?
