# Re-review: MVP fixes (2026-11-25)

Mode: report-only. Lead had already confirmed all checks green: 248 TS tests and 89 Rust tests, plus clippy, fmt and the anti-ban script. I verified every fix by reading the code, not by trusting the fix report.

**Score: 8.5/10.** All Critical and High items are fixed correctly. No new ban risk. One new Medium bug (M-N1: the "settings were reset" notice can never show). The rest is Low.

## 1. Prior findings: verification

| ID | Status | Evidence |
|---|---|---|
| C1 | FIXED | `tauri-bridge.ts:36,50` types the payload as an array. `use-app-controller.ts:275` checks `Array.isArray`. Reducer `limits` (`app-state-reducer.ts:125`) replaces the map. Badge is wrapped in its own boundary (`app.tsx:46`). Rust `emit_state` sends `Vec`. |
| H1 | FIXED | `use-trade-search.ts:31` returns early. Search button is disabled with `noLeague` (`filter-panel.tsx:101`). Rust `trade_search.rs:13` rejects a blank league before the cache and before the limiter. |
| H2 | FIXED | `async_gate.rs:63` returns `Throttled` when the wait exceeds 4 s, and nothing is recorded or sent. It maps to `RateLimited` (`trade/mod.rs:66`). Banner countdown is manual-retry only, shown at 0 (`error-banner.tsx:27`). **No auto-retry anywhere**: the only `setInterval`s are countdowns, and no effect calls search. |
| M1 | FIXED | Buckets use `mono_ms`. Load converts with `mono + (until - wall)`, and `load_locks` keeps only `until > wall`, so it cannot underflow. Persist filters `> mono` before subtracting. Both are correct. |
| M2 | FIXED | Every write goes through `SettingsStore::update` under one std Mutex. No `.await` while locked (all callers are sync). Poison is handled with `into_inner`. No lock-order cycle: the window event handler only sends on a channel, and the worker thread takes the lock. `merge_user_edits` keeps `paused`/`window_pos`. |
| M3 | FIXED | One worker thread with an mpsc channel. `debounce_latest` is correct (flushes on disconnect). |
| M4 | FIXED | `force` skips the cache but still goes through `send`, so the limiter applies. Empty lists are never cached. Stale list is used on error, but a 429 still surfaces. Reload spam: a newer `acquire` cancels the older waiter (generation counter), waits over 4 s are refused, so the floor stays 1 request per 2 s (default rule, or 70% of the learned rule). Safe. |
| M5 | FIXED | `AtomicU64` TTL with `set_ttl_min` on save. `apply_debug` uses `set_max_level`. Clamped to 5..=1440 on load, merge, provider and UI. No overflow. |
| M6 | MOSTLY | Refiner is correct for essences, liquids, bones, artifacts, catalysts and idols (I simulated it over every `Currency`/`SoulCore` item in `items.ndjson`). Misroutes are in L-N1. |
| L1 | FIXED | Exception: `poe_ninja_provider.rs:65,136,150` still use `lock().ok()`. A poisoned lock silently disables the memory cache (it falls back to disk/network within TTL, so no ban impact). Nit. |
| L2 | FIXED | No `eprintln!` left. |
| L3 | FIXED | `fs_atomic` is used by all 4 writers. Unique tmp name `<name>.<pid>.<seq>.tmp`. |
| L4 | FIXED | `AppError::Io`. en/vi strings present. |
| L5 | FIXED | `stableStringify` remains only as an internal helper (`query-object-utils.ts:40`). Not exported from the index. |
| L6 | Not fixed (accepted) | UI-mitigated, and the gate's cancel-older behaviour also limits it. |
| L7 | FIXED | Allow-list test added. |
| L8 | FIXED, with a sync gap | See L-N2. |
| L9 | FIXED | 429 is handled before the body is read. |

## 2. Regression hunt

### Critical / High
None.

### Medium

**M-N1. The "settings were reset" notice can never appear (corrupt-file recovery flag is lost)**
- `lib.rs:26` calls `store.load()` at startup. On a corrupt file this renames it to `.bak` and returns `recovered: true`, but only `settings`/`debug`/`paused`/`window_pos` are kept.
- Later the UI calls `get_settings` (`settings_commands.rs:12-14`), which calls `store.load()` again. The file is now missing, so it returns defaults with `recovered: false`.
- Result: `settingsRecovered` is never true, and the user is never told their settings were reset. The module doc ("returns the load result once (with `recovered` flag)") says otherwise.
- Fix: keep the startup flag in `SettingsStore` (e.g. `recovered: AtomicBool`, set in `load_unlocked`, and have `get_settings` return `swap(false)`). Or manage the startup `LoadedSettings` and return it from `get_settings`. Add a test: corrupt file, then two `load()` calls; the command must still report `recovered` once.

### Low

**L-N1. Refiner misroutes a few names. The result is "no aggregator price", not an error.**
- `price-overview-key-refiner.ts:15`: `\bSplinter\b` sends "Simulacrum Splinter" (a Delirium item), "Petition Splinter" and "Runic Splinter" to `Breach`.
- `:12`: `\bLiquid\b` sends "Liquid Verisium" to `Delirium`.
- `Distilled` and `Instill` match nothing in the PoE2 data. They are dead patterns.
- MapFragment "Breachlord Sac" goes to `Fragment`, and Breachstone goes to `Breach`. Overview membership is unverified.
- Fix: use `/^Breach Splinter$|\bCatalyst\b/` for Breach, add `Simulacrum Splinter` to Delirium, exclude `Verisium`, and drop the dead patterns.

**L-N2. `FilterMinInput` text can drift from the query**
- `filter-min-input.tsx:14-18` only resyncs when the preset `value` changes.
- Scenario: the user clears ilvl (text `""`, filter disabled), then copies a new item with the same ilvl. The value has not changed, so the box stays blank while the new preset is enabled and sends `min: N`.
- Same drift when the user re-ticks the checkbox after clearing: the box shows blank but the old value is sent.
- Fix: key the `FilterPanel` by `cur.rawText` (remounts per item). In `onItemFilter` for the checkbox, also resync the text, or show `value` whenever `!disabled`.

**L-N3. Last window move before quitting is dropped; minimised positions are saved**
- `window_placement.rs:48-51`: `tx` lives in the event closure, so a move made less than 1 s before quitting is never flushed (the process exits, the thread is detached).
- On Windows, minimising fires `Moved(-32000,-32000)`. That gets saved, so the next launch falls back to the secondary monitor.
- Fix: flush on `CloseRequested`/`Destroyed` (send, then `update` synchronously). Skip saving when `window.is_minimized()`. Low UX only.

**L-N4. A literal `Retry-After: 0` yields `retryAfterSecs: 0`, so the Retry button shows immediately**
- `trade/mod.rs:89-96`: it uses `headers.retry_after_s` when the header is present, even when it is 0. The backend lock is still 60 s or the penalty.
- Clicking Retry is refused by the gate (no request sent). The badge/lock still disables Search via the snapshot.
- Fix: `headers.retry_after_s.filter(|&s| s > 0).or(snapshot locked secs)`. No ban risk.

**L-N5. `leagues()` returns `Err(RateLimited)` even when a stale list exists**
- `trade_leagues.rs:47`: on startup, a persisted data lock or a `Throttled` refusal plus an expired cache leaves the league dropdown empty, even though a stale copy is on disk.
- Fix: on `RateLimited`, return the stale list when known, keeping `Err` only when there is no copy (or on `force`, so Reload shows the error).

**L-N6. Small timing gap between reading the clock and taking the bucket lock**
- `rate_limit/mod.rs:49-50,61-62`: `now` is read before the bucket lock is taken. Two concurrent callers can push stamps out of order by a few ms. That breaks the sorted-suffix assumption in `policy_bucket.rs:88` by at most a few ms of expiry error, which is negligible.
- Fix: read `mono_ms()` after taking the lock.

**L-N7. Settings dialog draft can wipe an auto-picked league**
- `settings-dialog.tsx:159`: if the dialog opens before `loadLeagues` auto-picks a league, `draft.league === ""`. The `<select>` shows the first option but holds `""`, so Save persists an empty league again.
- Fix: initialise the draft league from `leagues[0]` when it is empty, or add an explicit empty option.

### Checked and OK
- **SettingsStore locking:** no await while locked. Sync Tauri commands block the main thread only for a small file write. No reentrancy (the `update` closure only mutates a struct). Poison-safe.
- **Debounce worker:** exits only on disconnect, which happens at window drop. Acceptable apart from L-N3.
- **Throttled semantics:** nothing is recorded on refusal. Re-clicking Search during the countdown re-checks without sending. Retry is manual only.
- **`fs_atomic` on Windows:** `std::fs::rename` uses `MoveFileExW(MOVEFILE_REPLACE_EXISTING)` (confirmed in std source, 1.91), so it **replaces** an existing destination. It can fail with `ERROR_ACCESS_DENIED` if another process (AV, indexer, an editor) holds the destination open without `FILE_SHARE_DELETE`. Rust's own opens share delete, so in-process readers are fine. Same-path concurrent writers are serialised:
  - settings: by the store mutex
  - locks: by the buckets mutex
  - ninja cache: by the gate mutex
  - leagues: rare, and only logs a warning on failure

  The `concurrent_writers` test only runs on Linux. Optional: retry the rename 2-3 times on `PermissionDenied` (local file only, not network).
- **Mono clock:** `Instant` may not advance during system suspend on Linux. That only lengthens locks and windows, which is the safe direction. Wall time is used only at the persist/load boundary.

## 3. Anti-ban hard rules: re-check

| Rule | Status |
|---|---|
| No hooks/input injection/process access | PASS (arboard polling only) |
| All GGG requests through limiter | PASS (single `TradeClient::send`; `force` leagues also uses it; CSP `connect-src ipc:` and core-only capabilities unchanged) |
| No 429 auto-retry | PASS (no retry loop; banner retry is manual and only at 0; Throttled is never retried) |
| 1 click ≤ 2 GGG requests | PASS (search + fetch; a blank league sends 0) |
| No POESESSID / honest UA | PASS (reqwest has no cookies feature; UA unchanged) |
| Penalty lock persisted + restored | PASS (epoch conversion correct; lock is only extended) |
| Lock reflected in UI | PASS (C1 fixed) |

## Recommended actions
1. M-N1: preserve the `recovered` flag.
2. L-N1: refiner regex fixes (Splinter/Verisium).
3. L-N2 / L-N7: UI input sync.
4. L-N3 / L-N4 / L-N5: polish.

## Unresolved questions
1. Is poe.ninja overview membership for Breach, Abyss, Expedition, Idols and Breachstone verified live? It is still unverified in `overview_category_map.rs:2`.
2. Was the `recovered` flag lost before this fix pass, or was it introduced by the SettingsStore refactor? There is no git history to check. Either way it is broken now.
