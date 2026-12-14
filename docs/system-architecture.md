# System Architecture

Last updated: 2026-12-14 (PoE2 1.0 stat groups, opt-in mouse copy).

## Data flow

```
Clipboard watcher (Rust, arboard poll)  --item-copied {text, ts}-->  React UI
  UI: parseItem (TS) -> routePriceSource (price-source-router.ts)
      currency-like -> aggregatorKeyFor (price-overview-key-refiner.ts) -> invoke price_lookup
                       -> PoeNinjaProvider (memory -> disk -> network -> stale -> Err)
      rare/magic/...  -> user clicks Search -> invoke trade_search + trade_fetch
                       -> TradeClient::send -> RequestGate -> RateLimiter -> HTTP

All GGG / poe.ninja HTTP: Rust only (http_client, UA poe-filter-local/<version>, no cookies).
```

## Rust backend (`src-tauri/src`)

| Module          | Responsibility                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `clipboard/`    | Polling watcher, `should_emit` (Item Class check, change-only hash compare, paused flag). Emits `item-copied`, `watcher-state {paused}`.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `settings/`     | `SettingsStore` (managed `Arc`): single writer, see below.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `window/`       | `pick_monitor` (prefer non-primary, else primary); `window_placement` restores saved pos if visible, skips minimised sentinel `(-32000,-32000)`, debounces moves (mpsc worker, flushes on close).                                                                                                                                                                                                                                                                                                                                                                           |
| `mouse_copy/`   | Opt-in (`mouseCopyButton`, Windows only). `MouseCopyController::apply` installs/removes a `WH_MOUSE_LL` hook thread (`windows_mouse_hook.rs`) on save and startup. Foreground "Path of Exile 2" + chosen XBUTTON: swallow press and release, send one Ctrl+Alt+C via `SendInput` from a sender thread (`copy_chord_sender.rs`; scan codes set, result checked, key-ups retried). Passes through when Shift/Ctrl/Alt is held or our own window is foreground (avoids sending WM_GETTEXT to our UI thread from the hook). Non-Windows: no-op. Hook not installed while `off`. |
| `rate_limit/`   | Header-driven limiter (keys `search`, `fetch`, `data`), 70% margin, persisted 429 lock, `async_gate`, `rate-limit-state` snapshots.                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `trade/`        | `TradeClient` (search, fetch, leagues), 3 min search result cache, upstream error mapper.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `price/`        | `PriceProvider` trait, `PoeNinjaProvider`, disk cache, `overview_category_map`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `commands/`     | Tauri commands (below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `fs_atomic.rs`  | `write_atomic` / `write_json_atomic`: unique tmp name per write, then rename. Used by settings, locks, price cache, leagues.                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `app_error.rs`  | `AppError` enum shared with UI (below).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `logging_setup` | `<install dir>/logs/app.log` (fallback `<data>/logs`), 5 MB x 3 rotation. Warn: upstream/transport/429 failures. Debug: `outbound request #N kind=...`, rejected (400) query body; never URL or item text. `apply_debug` switches level live.                                                                                                                                                                                                                                                                                                                               |

### Tauri commands

`trade_search`, `trade_fetch`, `leagues_list(force?)`, `price_lookup`, `get_settings`, `save_settings`, `set_paused`, `get_paused`, `open_trade_search(league, queryId)`.

`open_trade_search` builds `https://www.pathofexile.com/trade2/search/poe2/{league}/{queryId}` in Rust (league url-encoded, query id must be 1-4096 base64url chars `[A-Za-z0-9_=-]`; trade2 ids are gzip+base64url of the query) and opens it in the OS default browser via the `open` crate (Rust only, no shell plugin; makes no request itself). The listings table's last column ("Seller" / "Trade ↗") calls it with the league captured at search time, so the user can contact sellers on the official site. Seller names are still never shown in the app.

### Events

| Event              | Payload                                                                               |
| ------------------ | ------------------------------------------------------------------------------------- |
| `item-copied`      | `{ text, ts }`                                                                        |
| `watcher-state`    | `{ paused }`                                                                          |
| `rate-limit-state` | `RateLimitState[]` (JSON array, one entry per limiter key; UI replaces its whole map) |

### AppError

Serialized as `{ kind, ... }` (camelCase fields):

| kind           | Fields              | Source                                                 |
| -------------- | ------------------- | ------------------------------------------------------ |
| `rate_limited` | `retryAfterSecs`    | Penalty lock, gate throttle (wait > 4 s), upstream 429 |
| `network`      | `message`           | Transport failure                                      |
| `upstream`     | `status`, `message` | Non-429 HTTP error                                     |
| `io`           | `message`           | Data dir create, settings save, cache/lock write       |
| `parse`        | `message`           | Malformed upstream JSON                                |

The UI mirrors this in `src/ui/tauri-contract-types.ts`; `src/ui/ui-error.ts` maps kinds to banner copy.

## Rate limiting

- **Gate**: `RequestGate` sleeps for a slot only up to `MAX_GATE_WAIT_MS` (4000 ms).
  - Longer wait or active lock: `GateError::Throttled` / `Locked` -> `AppError::RateLimited`. Request is **not sent**.
  - A newer request for the same key supersedes the older waiter (`Cancelled`).
- **No auto-retry.** `ErrorBanner` shows a live countdown; the Retry button appears only when it reaches 0 and only on user click.
- **429 handling**: body is not read; `Retry-After` header is used. A header of `0` or absent falls back to the real remaining lock time.
- **Clocks** (`rate_limit/clock.rs`):
  - `mono_ms()` (`Instant`) drives sliding-window math; it never goes backwards, so wall-clock jumps cannot reopen a window.
  - `now_ms()` (epoch) is used only for persisted lock expiry and cache ages. Converted at persist/load time.
- **Leagues** (`trade/trade_leagues.rs`): 24 h cache (`<data>/leagues.json`). Empty responses are never cached. On fetch error, the known list (memory or disk) is returned. On 429 the stale list is returned unless `force` is set (Settings "Reload"), in which case the lock is surfaced. The UI re-validates the saved league against every fetched list (`src/ui/league-validation.ts`): if it is empty or no longer listed (ended temp league; trade2 answers 400 "Invalid query" there), `leagues[0]` is saved and a dismissible notice shown. A search 400 triggers one forced reload for this check before the generic "bad query" banner.

## Settings

`SettingsStore` is the only writer of `settings.json`.

- `update(|s| ...)` runs read-modify-write under one mutex. `save_settings` merges only UI-editable fields (`league`, `language`, `ninjaTtlMin`, `debug`) and returns the persisted result. `paused` and `windowPos` are Rust-owned and set via `set_paused` / window placement through the same store.
- Corrupt file: renamed to `settings.json.bak`, defaults loaded, `recovered` flag set. `load_for_ui()` reports it to the UI exactly once, even if recovery happened at startup.
- Values are sanitized on every load and save. `ninjaTtlMin` is clamped to 5..1440 (default 45).
- Live apply on save: `PoeNinjaProvider::set_ttl_min` (atomic), `logging_setup::apply_debug`, and `MouseCopyController::apply`. No restart needed.

Fields: `league`, `language` (`en`|`vi`), `ninjaTtlMin`, `paused`, `windowPos`, `debug`, `mouseCopyButton` (`off`|`mouse4`|`mouse5`, default `off`; unknown values load as `off`). No secrets.

## Price pipeline

1. **Category to key** (TS): `aggregatorKeyFor(category, refName)` maps game-data categories to poe.ninja overview keys. Name rules split items that share a game-data category (e.g. Essence, Liquid -> Delirium, Abyss bones, Flux -> Expedition, Catalyst/Breach Splinter -> Breach). Artifacts, Coinage, Petition Splinter, Runic Splinter and Liquid Verisium have no overview and stay `Currency` (no price shown).
2. **Key to overview** (Rust): `overview_type` maps keys to poe.ninja PoE2 `exchange/current/overview` types.
3. **Lookup**: memory cache -> disk (fresh per `ninjaTtlMin`) -> network -> stale disk/memory -> error. Single in-flight fetch per (league, overview).

Overview types, all verified live with HTTP 200 on 2026-11-26: `Currency`, `Fragments`, `Essences`, `Breach`, `Delirium`, `Abyss`, `Expedition`, `Ritual`, `Idols`, `UncutGems`, `Runes`, `SoulCores`.

Unique and gem items use a different path (no aggregator); the UI shows "No aggregator price" and the user runs a manual trade Search.

League names: poe.ninja PoE2 league names equal trade2 league ids (verified), so the same value is passed to both.

## Trade query (TS)

- `trade-query/` builds trade2 queries from parsed items: presets, stat filters, property filters, min inputs.
- Property filters map to trade2 ids: `equipment_filters` (`ar`, `ev`, `es`, `ward`, `block`, `dps`, `pdps`, `edps`, `crit`, `aps`, `spirit`) and `map_filters`. Ids are live-verified and covered by `trade-filter-id-allowlist.test.ts`.
- `FilterMinInput`: clearing a min drops the filter; typing re-enables it. Resyncs when re-enabled.

## Frontend (`src`)

- `parser/`: port of Exiled-Exchange-2 parser (MIT). `parseItem(text)` returns a Result. Data from `public/data/en/{items,stats}.ndjson`.
- Stat groups (PoE2 1.0): a `stats.ndjson` line may be a group (`resolve` strategy, `stats: []` members). `assets/data/stat-group-interfaces.ts` defines `StatGroup` and helpers (`isStatGroup`, `statsOf`, `statMatches`). `parser/stat-group-resolver.ts` picks one member using item category, rarity and ref name (strategies: select, filter, only-type, with-ref, trivial-merge; ported from EE2, MIT, see NOTICE).
- Loader lookups: `STAT_BY_MATCH_STR_V2` / `STAT_BY_REF_V2` return the raw line (stat or group) for the resolver. `STAT_BY_MATCH_STR` / `STAT_BY_REF` are context-free (a group answers only when exactly one member matches). `pseudoStatByRef` returns the pseudo-id member of a group.
- `trade-query/`: presets, filters, `buildTradeQuery`, `routePriceSource`, refiner.
- `ui/`:
  - `app-state-reducer.ts`: `limits` action replaces the rate-limit map from `RateLimitState[]`; non-array payloads are ignored.
  - `use-app-controller.ts`: `loadLeagues(force)`; Reload sends `force=true`.
  - `tauri-bridge.ts`: the only module importing `@tauri-apps/api`.
  - `rate-limit-badge.tsx` wrapped in `RenderErrorBoundary` (`parse-error-boundary.tsx`).
  - `settings-dialog.tsx`: saves `draft.league || leagues[0]`; select shows the same value.
  - Search is disabled with "Pick a league first" when no league is set.
- `i18n/`: `en.json` / `vi.json`, key-parity test.

## Security and anti-ban

- Webview CSP: `default-src 'self'; connect-src 'self' ipc: http://ipc.localhost; ...`. Capabilities: core only (event, window). `'self'` in `connect-src` is required: the webview `fetch`es bundled `data/en/*.ndjson` (same origin, no remote).
- `scripts/check-anti-ban-rules.sh` (CI) checks source for input-hook and process-memory APIs, input crates in `Cargo.toml`, and remote hosts in CSP. See [code-standards.md](./code-standards.md).
- Anti-ban exception: `src-tauri/src/mouse_copy/` is the only place with input hook/injection APIs (`SetWindowsHookEx`, `SendInput`). The script allow-lists that path only. It is opt-in (`mouseCopyButton`, default `off`); when off, no hook is installed. Each press sends one Ctrl+Alt+C to the game, and only when PoE2 is foreground. Windows `windows-sys` features for this are scoped to `cfg(windows)` in `Cargo.toml`.
- At most 2 GGG requests per click (search + fetch). Load more = 1 fetch. No preload, no 429 retry.
- Automated tests never hit real GGG or poe.ninja (wiremock fixtures).

## Data on disk

Under `%APPDATA%/poe-filter-local` (Linux dev: XDG data dir):

| Path                                        | Content                                                                            |
| ------------------------------------------- | ---------------------------------------------------------------------------------- |
| `settings.json`, `settings.json.bak`        | User settings; backup after corrupt-file recovery                                  |
| `rate-limit-locks.json`                     | Persisted 429 penalty locks (epoch ms)                                             |
| `leagues.json`                              | Cached trade2 league list (24 h TTL)                                               |
| `cache/ninja/<league-slug>/<overview>.json` | poe.ninja overview cache                                                           |
| `logs/app.log` (+ rotated)                  | Application log; only when the install dir is read-only (normally next to the exe) |
