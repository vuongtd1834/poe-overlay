# Changelog

## Unreleased - 2026-12-14

### Fixed

- After clicking Search, the next in-game Ctrl+Alt+C or mouse copy button did nothing: our window kept keyboard focus, so the game never copied the item. Search now hands focus back to the Path of Exile 2 window (Windows, `focus_game_window` command; minimised game is left alone).

## 0.4.0 - 2026-12-14

### Added

- Opt-in setting `mouseCopyButton` (`off` | `mouse4` | `mouse5`, default `off`, Windows only). When set, the chosen side button copies the hovered item while Path of Exile 2 is the foreground window: the press is swallowed and one Ctrl+Alt+C is sent (1 press = 1 game action). In other windows the button passes through. Setting `off` removes the hook. Module: `src-tauri/src/mouse_copy/`. This is the only input hook/injection code and is allow-listed in `scripts/check-anti-ban-rules.sh`.
- PoE2 1.0 game data (Exiled-Exchange-2 commit `7f0baaaf7d`). `stats.ndjson` now holds stat groups (`resolve` strategy). New `stat-group-interfaces.ts` and `stat-group-resolver.ts` pick one stat from the item's category, rarity and ref name.
- Item categories: `Trap` (`TrapTool` -> `weapon.trap`) and `Targe` (-> `armour.shield`).

### Changed

- Loader: `STAT_BY_MATCH_STR_V2`, `STAT_BY_REF_V2` return raw lines (stat or group). `pseudoStatByRef` finds the pseudo-id stat in a group. `STAT_BY_MATCH_STR` and `STAT_BY_REF` keep their context-free behaviour.
- Clipboard text: zero-width spaces (U+200B) are stripped before parsing.

### Fixed

- "Item not found" for PoE2 1.0 bases.
- Mod lines with new 1.0 wording did not match their stat.
- Items copied without the `Item Class:` line (copy starts at `Rarity:`, e.g. reward windows or the gem panel) were ignored by the clipboard watcher, and non-gem items in that form were mis-parsed as gems.

## 0.3.0 - 2026-12-08

### Fixed

- "Trade ↗" link failed with "invalid query id". trade2 query ids are now base64url gzip tokens (~150+ chars with `-`/`_`), but `open_trade_search` only accepted 1-64 alphanumerics. It now accepts `[A-Za-z0-9_=-]`, up to 4096 chars.
- Search failed with 400 "Invalid query" after the temp league ended (before 1.0): the saved league was never re-checked. The saved league is now validated against the league list (A): at startup, and on a search 400, where leagues are force-reloaded once (B). If the saved league is gone, `leagues[0]` is saved and a dismissible "league ended, switched to X" banner replaces the "bad filters" error. A listed league is never changed; an empty list never triggers a switch.

### Changed

- Log file now lives next to the exe (`<install dir>/logs/app.log`), falling back to `%APPDATA%\poe-filter-local\logs` when the install dir is read-only. Startup line records version + log path.
- Logged at warn: every non-2xx / 429 / transport failure (limiter key + GGG message), search 400 with league, price lookup and open-browser failures. Info: fetched league ids. Debug only: the rejected search query body (item mods, never item text).

## 0.2.0 - 2026-12-08

### Added

- Listings table: last column "Seller" with a "Trade ↗" link per row. Opens the current search on the official trade site (`/trade2/search/poe2/{league}/{queryId}`) in the default browser so the seller can be contacted there. New Rust command `open_trade_search` builds and validates the URL (webview cannot open arbitrary URLs); `open` crate added. Open failures show a non-retryable "could not open the trade site" banner; listings and load more are untouched.

### Changed

- App/shortcut icon: replaced blue placeholder square with a mirror-currency style icon (gold-framed mirror). Vector source `src-tauri/app-icon.svg`; all sizes regenerated.

### Fixed

- Settings dialog: Save and Cancel buttons were vertically misaligned (`button.primary` top margin inside `.row`).
- Clipboard watcher re-emitted an unchanged clipboard item every 5 s (time-based dedupe window), wiping trade search results and filter edits ~5 s after each copy. `should_emit` is now change-only: same item never re-fires; clipboard switching to non-item text/non-text resets it so re-copying the same item later still triggers.

## 0.1.0 (unreleased) - 2026-11-26: review fixes

Two review rounds on the MVP (2026-11-25 review, 2026-11-26 re-review). Tests: 258 TS (was 194), 94 Rust (was 89 after round 1).

### Changed

- Rate limit: gate refuses waits > 4 s (`Throttled` -> `RateLimited`, request not sent). Banner shows a live countdown; Retry only at 0 and only on click.
- `rate-limit-state` event payload is `RateLimitState[]` (array). UI reducer replaces its map; non-array payloads ignored.
- `leagues_list(force)`: Reload forces a network fetch. Empty lists are never cached. Fetch errors fall back to a stale list; 429 falls back to stale unless forced.
- Trade search requires a league: Search is disabled with "Pick a league first"; the Rust command rejects a blank league before touching the limiter.
- Price keys: `price-overview-key-refiner.ts` routes Essence, Delirium, Abyss, Expedition, Breach, Idol, Rune, Breachstone and similar items to their poe.ninja overview. Artifacts, coinage, splinters (except Breach) and Verisium stay unpriced. A test checks every emitted key exists in the Rust map.
- Settings TTL is clamped to 5..1440 min and applied live; debug logging toggles live.
- `AppError::Io` added (data dir, settings save, cache and lock writes) with EN/VI messages.

### Fixed

- Settings: single writer (`SettingsStore`) with mutex-guarded read-modify-write. Concurrent saves, pause toggles and window moves no longer lose each other's updates. Corrupt-file `recovered` flag reported to the UI exactly once, even after startup recovery.
- Rate limiter: sliding windows run on monotonic time, so a wall-clock step back cannot reopen a window. Persisted lock expiry stays epoch-based.
- 429 with `Retry-After` of 0 or missing header reports the real remaining lock.
- Atomic writes for settings, locks, price cache and leagues via a shared helper with unique temp files.
- Window: minimised sentinel position `(-32000,-32000)` is never saved; pending position flushed on close.
- Settings dialog saves the league shown in the select (`draft.league || leagues[0]`).
- Min filter inputs: clearing a value drops the filter; typing re-enables it; input resyncs when re-enabled.
- Badge rendering wrapped in an error boundary.
- Poisoned locks recovered instead of panicking. `eprintln!` replaced by `log::warn!`.
- Stray agent-memory directory removed from `src-tauri/`.

### Removed

- `stableStringify` from the public index; `should_emit` paused parameter (now tested) and stale comments cleaned up.

### Verified

- poe.ninja PoE2 overview types live (HTTP 200): Currency, Fragments, Essences, Breach, Delirium, Abyss, Expedition, Ritual, Idols, UncutGems, Runes, SoulCores.
- poe.ninja league names equal trade2 league ids.
- Property filter ids (`equipment_filters`, `map_filters`) live.

## 0.1.0 (unreleased) - 2026-11-25

- Scaffold Tauri 2 + React + TS; rate limiter; trade2 client; EE2 parser/query-builder port; poe.ninja provider; clipboard watcher, settings, window placement; EN/VI UI.
- Phase 09: release-windows workflow (draft release, unsigned), anti-ban check script in CI, debug outbound request counter (`app.log`), generated icon set, docs, Windows smoke checklist.

## Windows smoke results

Pending (see [windows-smoke-checklist.md](./windows-smoke-checklist.md)). Record PASS/FAIL per check here once run.
