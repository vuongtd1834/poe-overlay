# Fix: re-review findings (2026-11-26)

All green: pnpm lint/typecheck/test (258), anti-ban script, cargo fmt/clippy -D warnings/test/build.

| ID | Fix | Test |
|---|---|---|
| M-N1 | `SettingsStore.recovered: AtomicBool` set on corrupt backup; `load_for_ui()` ORs+swaps it (once); `get_settings` uses it | `recovered_flag_survives_startup_load_and_is_reported_once_to_ui` |
| L1 | poe_ninja_provider mem lock poison-safe (3 sites, `into_inner`) | n/a |
| L-N1 | refiner + live fixture, see below | `routes every live poe.ninja overview item...` (+ new it.each rows) |
| L-N2 | `FilterPanel key={cur.rawText}`; `FilterMinInput` takes `disabled`, resyncs text on re-enable/stale | `FilterMinInput sync` |
| L-N3 | window_placement: skip minimized / (-32000,-32000); flush pending pos on CloseRequested/Destroyed | `minimised_sentinel_position_is_not_savable` |
| L-N4 | `retry_after_or_lock`: header 0/absent -> real lock remaining | unit + wiremock `retry_after_zero_reports_real_lock_remaining` |
| L-N5 | leagues: RateLimited + known stale list + !force -> Ok(stale); force -> Err | wiremock `rate_limited_leagues_return_stale_list_unless_forced` |
| L-N6 | `mono_ms()` read after bucket lock (try_acquire/on_response/snapshot) | n/a (timing) |
| L-N7 | SettingsDialog saves `draft.league \|\| leagues[0]`, select shows same | `SettingsDialog league draft` |

Deleted stray `src-tauri/.claude/` (agent-memory only).

## L-N1 live poe.ninja findings (10 GETs, UA poe-filter-local-dev, >=2.2s gap, league Runes of Aldur)
All 10 returned 200 with items: Currency(44) Fragments(17) Essences(19) Breach(25) Delirium(18) Abyss(12) Expedition(13) Ritual(35) Idols(28) UncutGems(34). No type dropped. Runes + SoulCores NOT probed (budget 10) -> still unverified. Response items are under top-level `items` (not `core.items`).
Membership facts:
- Breach: Breach Splinter, Breachstone, all Catalysts. Fragments: Simulacrum Splinter (reviewer guessed Delirium: wrong), Breachlord Sac, pinnacle keys (PinnacleKey/VaultKey cats), Shattered Triskelion.
- Delirium: Liquids only. Abyss: bones + Gazes (SoulCore cat). Expedition: Fluxes, Sagas (Omen cat), Logbook (MapFragment). Ritual: Omens + An Audience with the King / Head of the King.
- NOT in any overview: Artifacts, Coinage, Petition Splinter, Runic Splinter, Liquid Verisium -> now stay `Currency` (no price; no wrong overview).
Refiner changes: dropped dead `Distilled/Instill`, Artifact/Coinage->Expedition; Liquid excludes Verisium; Splinter only exact `Breach Splinter`; added Flux, Saga, Gaze, Simulacrum Splinter/Shattered Triskelion, Logbook, Ritual-fragments->Omen, PinnacleKey/VaultKey->Fragment. Trimmed names fixture: `src/trade-query/__tests__/fixtures/poe-ninja-overview-names.json` (tests only); test checks every fixture name against items.ndjson category.

## Unresolved
- Runes/SoulCores overview existence unverified live.
- Rust key "ritual" in overview map unused by refiner (harmless alias).
