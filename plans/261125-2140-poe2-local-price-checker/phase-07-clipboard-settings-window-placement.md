# Phase 07 — Clipboard watcher + pause + settings-store + window placement (Rust)

## Context Links
- Spec §5 components, §7 events (`item-copied`, `watcher-state`), §9 clipboard/window/settings rows

## Overview
- Priority: P1 | Status: completed | Effort: 6h
- Polling clipboard watcher (250ms) with pure `should_emit`; pause toggle; JSON settings store w/ corrupt recovery; `pick_monitor` pure fn + startup placement; file logging.

## Key Insights
- Clipboard: `arboard` crate (or `tauri-plugin-clipboard-manager` read-only from Rust side). Polling = no OS hook (anti-ban rule 1). Windows clipboard may be locked by game briefly -> skip tick.
- Dedupe: hash (xxhash/sha256) of text; same hash within 5s -> skip.
- Non-item text never logged/stored — only hash kept in memory for dedupe of item texts.
- Tauri 2: `app.available_monitors()`, `primary_monitor()`, `window.set_position()`; Tauri monitor API sufficient, no win32 calls.

## Requirements
- Functional:
  - `should_emit(text, last_hash, last_ts, now, paused) -> Option<hash>`: starts with `Item Class:`, len <= 16KB, not paused, not (same hash && <5s).
  - Emit `item-copied {text, ts}`; `set_paused(bool)` -> emit `watcher-state`; paused persisted in settings.
  - Settings `{ league, language: "en"|"vi", ninjaTtlMin: 45, paused, windowPos?, debug }` at `%APPDATA%/poe-filter-local/settings.json`; corrupt -> rename `.bak`, defaults, flag `recovered` for UI notice.
  - `pick_monitor(monitors, saved_pos) -> (monitor, pos)`: saved pos valid (inside some monitor) -> use; else first non-primary; else primary; center window.
  - Logging: `tauri-plugin-log` or `tracing` + rolling file 5MB, `%APPDATA%/poe-filter-local/logs`.
- Non-functional: watcher thread low CPU; pure fns unit-tested.

## Architecture
```
src-tauri/src/clipboard/
  mod.rs
  should_emit.rs            // pure fn + tests
  clipboard_watcher.rs      // thread loop 250ms, arboard read, emit via AppHandle
src-tauri/src/settings/
  mod.rs
  settings_model.rs         // Settings struct + Default
  settings_store.rs         // load/save atomic, corrupt -> .bak
src-tauri/src/window/
  mod.rs
  pick_monitor.rs           // pure fn over MonitorRect structs + tests
  window_placement.rs       // tauri glue: read monitors, apply, save pos on move (debounced)
src-tauri/src/logging_setup.rs
src-tauri/src/commands/{settings_commands.rs, watcher_commands.rs}
```

## Related Code Files
Create: above. Modify: `lib.rs` (setup hook: settings load -> logging -> placement -> show window -> start watcher), `tauri.conf.json` (window visible:false already), `Cargo.toml` (arboard, xxhash-rust or sha2, directories, tracing/tracing-appender).
Uses `app_paths.rs` from phase 01 (no hardcoded paths).

## Implementation Steps
1. (app_paths done in phase 01.)
2. settings_model + store; tests: missing file -> defaults; corrupt -> .bak + defaults; roundtrip.
3. should_emit + tests: non-item, oversized, paused, dedupe within/after 5s, different item.
4. watcher loop: std thread, AtomicBool paused, read errors -> continue; never log text.
5. Commands: `get_settings`, `save_settings`, `set_paused`.
6. pick_monitor + tests: 1 monitor; 2 monitors -> non-primary; saved pos on removed monitor -> fallback; saved pos valid -> keep.
7. window_placement glue; on `Moved` event save pos (debounce 1s); on monitor change at startup only (MVP).
8. Logging setup w/ 5MB rotation; item text logged only on parse error in debug (frontend decides).

## Todo List
- [x] settings model/store + tests
- [x] should_emit + tests
- [x] watcher thread + pause
- [x] settings/watcher commands
- [x] pick_monitor + tests
- [x] window placement glue
- [x] logging setup

## Success Criteria
- cargo tests green; dev run on Linux: copying `Item Class:` text emits event once per 5s; other text ignored; window opens on 2nd monitor if present.

## Risk Assessment
- arboard Linux/Wayland quirks in dev -> fine for Windows target; test on Windows in phase 09.
- Polling vs clipboard listener: polling chosen (no hook) at small CPU cost.
- DPI scaling: use physical positions consistently.

## Security Considerations
- No input hooks; read-only clipboard; non-item text discarded immediately.
- Settings contains no secrets (no POESESSID field — add test asserting struct fields).

## Next Steps
- Phase 08 Settings UI + PauseToggle + item-copied listener.

## Success Criteria Status (2026-11-26)
- [ ] Runtime GUI check on Linux (clipboard once per 5s, 2nd-monitor placement) not run; cover in Windows smoke (phase-09).

## Implementation Notes (completed 2026-11-25)
- Deviations: hash = FNV-1a (no dep); logging = custom size-rotating logger over `log` (5MB x3), not tracing; arboard without default features.
- Post-review: single SettingsStore writer (M2); one debounce worker thread for window pos (M3); recovered flag kept across startup and `get_settings` (M-N1); minimised/off-screen sentinel positions not saved, pending pos flushed on close (L-N3); monotonic clock for dedupe/limits (M1); debug + TTL apply live (M5).
