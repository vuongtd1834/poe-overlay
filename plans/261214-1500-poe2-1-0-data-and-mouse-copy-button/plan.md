# PoE2 1.0 data update + mouse-button item copy

Status: code complete, Windows smoke test pending | Branch: main | Created: 2026-12-14

## Context
- EE2 upstream `7f0baaaf7d` (2026-12-13, "data update day 2", after "data update for 1.0") vs ported `cca30662`.
- New stats.ndjson format: 46 lines are stat GROUPS `{resolve:{strat,test|kind}, stats:Stat[]}` (select 27, trivial-merge 16, filter/only-type/with-ref 1 each). Current loader assumes every line is a `Stat` -> crashes/doesn't index groups. Common mods affected (% inc Armour/Evasion, max Life, Movement Speed, Attack Speed, Spirit, all Attributes...).
- New item categories in items.ndjson: `Targe` (44), `TrapTool` (22), `AssassinCoin` (2). Missing enum -> no trade category.
- client_strings unchanged upstream.
- User decision: mouse button copy = opt-in setting, Win32 LL mouse hook + one Ctrl+Alt+C via SendInput, only when PoE2 window focused; anti-ban script gets narrow allow-list for that module.

## Phase 1: data + stat groups (TS)
- [x] Replace `public/data/en/{items,stats}.ndjson` with upstream 7f0baaaf7d; update NOTICE commit
- [x] Interfaces: `StatGroup`, `StatOrGroup`, `StatGroupResolver`
- [x] Loader: index groups (ref/matcher -> StatOrGroup), flatten for STATS_ITERATOR; `STAT_BY_MATCH_STR_V2`, `STAT_BY_REF_V2`, `pseudoStatByRef`; keep `STAT_BY_MATCH_STR` (unique-in-group)
- [x] New `stat-group-resolver.ts` (port `_resolveTranslation`, no mutation of shared stats)
- [x] `tryParseTranslation(stat, modType, {itemCategory,itemRarity,refName})`; drop "From Nothing" hack (handled by `(...)`/`()` strip upstream)
- [x] meta: `Trap="TrapTool"`, `Targe`; ARMOUR/WEAPON/socket/trade-category maps
- [x] Strip ZWSP from clipboard text
- [x] Tests: loader group parsing, resolver strategies, real-data regression

## Phase 2: mouse button copy (Rust + UI)
- [x] Setting `mouseCopyButton: "off"|"mouse4"|"mouse5"` (default off), merge + sanitize
- [x] `src-tauri/src/mouse_copy/` Windows-only: hook thread start/stop, PoE2 foreground check, swallow button, SendInput Ctrl+Alt+C on worker thread; no-op on non-Windows
- [x] Apply at startup + on save_settings
- [x] Settings dialog select + i18n en/vi
- [x] Anti-ban script allow-list `src-tauri/src/mouse_copy/`

## Phase 3: verify + docs
- [x] pnpm lint/typecheck/test, cargo fmt/clippy/test, anti-ban script
- [x] Docs: changelog, architecture (anti-ban exception), smoke checklist

## Unresolved
- trade2 category ids for Targe/Trap taken from upstream (`armour.shield`, `weapon.trap`); not verified live.
- Review (8/10) fixes applied: no GetWindowTextW on own window (stall/deadlock), SendInput result checked + key-up retry, scan codes, allow-list narrowed to hook/inject APIs, per-button release swallow, no panic on spawn, pass-through when modifier held. Sender split into `copy_chord_sender.rs`.
- Not ported (YAGNI, unused): `isSocketBound`, `exchangeable`, `resolveFirstStatRef`, Coin category.
- Untested on real Windows: raw-input acceptance of injected chord, elevated PoE2 (UIPI blocks SendInput).
