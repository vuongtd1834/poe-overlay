# Phase 07 + 06 implementation report
Status: both completed. fmt/clippy(-D warnings)/test green (46 unit + 7 wiremock + 7 limiter).

## Phase 07 (17 tests)
src-tauri/src/: clipboard/{mod,should_emit,clipboard_watcher}.rs, settings/{mod,settings_model,settings_store}.rs, window/{mod,pick_monitor,window_placement}.rs, logging_setup.rs, commands/{settings_commands,watcher_commands}.rs. Commands: get_settings, save_settings, set_paused, get_paused. Events: item-copied {text, ts}, watcher-state {paused}.
Deviations: hash = FNV-1a (no dep); logging = small custom size-rotating logger over `log` (5MB x3), not tracing; arboard w/o default features. Settings window_pos saved debounced 1s.
## Phase 06 (14 tests)
src/price/{mod,price_provider_trait,price_entry,poe_ninja_provider,poe_ninja_types,overview_category_map,disk_price_cache}.rs, commands/price_commands.rs (`price_lookup(league, category, name)`), tests/price_provider_wiremock.rs, tests/fixtures/ninja/currency-overview.json. Reused http_client.rs + rate_limit::clock.
Shared edits (append-only): Cargo.toml (arboard, log[std]), lib.rs (setup, handlers, `pub mod price`), commands/mod.rs.
Live endpoint (3 curls): GET https://poe.ninja/poe2/api/data/index-state (leagues); GET https://poe.ninja/poe2/api/economy/exchange/current/overview?league=Runes%20of%20Aldur&type=Currency|Fragments -> {core:{rates:{exalted:488.4,chaos:7.32},primary:"divine"}, lines:[{id,primaryValue,volumePrimaryValue}], items:[{id,name,category,detailsId}]}. primaryValue is in divine; exalted = primaryValue*rates.exalted. No listing count -> listingCount null.
## Unresolved
- Unique + gem overviews not on this exchange endpoint (different poe.ninja search API); category map returns None -> price_lookup null (UI should offer trade search). Types Essences/Ritual/Runes/SoulCores/Abyss/Idols/etc. are unverified names.
- League name trade2 vs ninja: passed as-is (no normalization table).
- Window placement/clipboard untested at runtime (no GUI run); Windows check in phase 09.
