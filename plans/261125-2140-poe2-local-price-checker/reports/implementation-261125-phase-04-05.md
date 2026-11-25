# Implementation report: Phase 04 + 05 (EE2 parser/data + query builder)

Status: both completed. `pnpm typecheck`, `eslint .`, `pnpm test` (156 tests, 8 files) green; `pnpm build` ok.
`pnpm lint` fails only on `prettier --check` of `src-tauri/tests/fixtures/ninja/currency-overview.json` (other agent's file, not touched).

## Source
EE2 master `cca30662bf31eaf38bd711e2ec1a6b899a06c40e` (2026-09-06), MIT, recorded in `NOTICE` (full license text + attribution). Per-file MIT header on ported files.

## Phase 04 (src/parser, src/assets/data, public/data/en)
- Data: `public/data/en/{items,stats}.ndjson` (4063/2526 lines), `src/assets/data/client-strings-en.ts` (from client_strings.js), interfaces split into `game-data-interfaces.ts` + `translation-dict-interface.ts`.
- Loader `game-data-loader.ts`: `initGameData(source)`; `fetchDataSource` (Vite public dir, works in Tauri webview) / fs source in tests. EE2 prebuilt `.bin` hash indexes are not in repo -> in-memory Maps built at init (<300ms asserted). Idempotent shared promise.
- `trade-data-registry.ts`: EE2 downloaded trade2 items/stats via Vue store; here injected with `setTradeData()` (Rust owns networking). Empty by default.
- Parser: Parser.ts (2269 LOC) split into ~14 modules (header, name normalizers, db lookup, basic/combat properties, misc, map, endgame, modifiers, augment sockets, augment detection, pipeline, utils, types); stat-translations/advanced-mod-desc/modifiers/interfaces split further; all <200 LOC except data/types files.
- API `src/parser/index.ts`: `parseItem(text)` -> `{ok,value}|{ok:false,error:{code,message}}`; never throws; 16KB cap; codes `item.empty|too_long|wrong_language|unknown|parse_error`. `neverthrow` replaced by tiny local Result. `ParsedItem.hasAdvancedInfo` added (Ctrl+Alt+C detection). Unmapped mods stay in `unknownModifiers` (EE2's equivalent of `unrecognized`).
- No Vue: test `no-vue-imports.test.ts` + CI step in `.github/workflows/ci.yml` (grep).
- Shared edits: package.json (+@types/node dev dep), tsconfig (lib ES2023, types vite/client+node), ci.yml.

## Phase 05 (src/trade-query)
- `create-presets.ts` `createDefaultPreset(item,{league,...})`, `create-item-filters.ts` (+sections/special/constants), `create-stat-filters.ts` (exact + similar), `stat-filter-from-calculated.ts` + `stat-roll-window.ts` (EE2 percent windows), `empty-modifier-filter.ts`, `stat-filter-tweaks.ts`, `trade-query-builder.ts` + `trade-query-stat-groups.ts` (trade2 JSON; own `setIn`, no dot-prop), `price-source-router.ts`, `query-object-utils.ts` (`stableStringify` sorted keys), `pseudo-filters-stub.ts`.
- Router: `routePriceSource(item) -> {source: aggregator|trade|both, categoryKey, lookupName}`. categoryKey aligned to Rust `overview_category_map` keys (Currency, UncutGem, Fragment, Omen, SoulCore, Rune); gems -> "Gem", uniques -> "Unique" (Rust returns None for these today). Unique with rolled mods -> `both`.

## Tests
- parse-item 64, game-data-loader 4, no-vue 1, builder 36, router 14, filter-helpers 35 (+2 pre-existing) = 156. 26+22 snapshots.
- Ported EE2 unit tests: itemMaxModifiersBySlot, unidentified filters, ascendancy points.

## Fixtures
27 real in-game (Ctrl+Alt+C) copies from EE2 `specs/Parser/items.ts` in `src/parser/__fixtures__/` (rare/magic/normal armour+weapons, unique focus, rare/fake-all waystones, uncut gems, meta gem, charm, belt, ring, amulet, fractured, corrupted, unidentified base/tier, 3 runes bow, boots...).
Missing categories (README in fixtures dir): stacked currency (e.g. Exalted Orb), jewel, skill gem with level/quality (non-meta, non-uncut), plain Ctrl+C copy (test derives one from a real advanced copy by stripping `{}` headers + ranges), non-EN real copy (test uses a minimal French header, error path only), unique with many rolled mods on non-focus base. One fixture (Tablet) base is absent from bundled data -> asserted `item.unknown`.

## Deviations
- Dropped as PoE1-only/UI-only: calc-base, Vaal gem name, parseModifiersPoe2, Heist/Atzoatl/Mirrored Tablet/Coffin, saved-augment auto-fill, fill-augments (item-editor what-if, AppConfig-coupled), create-unique-filters (Mageblood only), EE2 extra "base item" preset, languages other than EN.
- Pseudo stats AND EE2 item-property filters (AR/ES/DPS/aps/crit/spirit, waystone property filters) stubbed (they live in `filters/pseudo/item-property.ts`). Query builder ignores those `item.*` ids except has_empty_modifier / rarity_magic.
- Added `applyDefaultTicks` (magic: all explicits; rare: T1/T2 explicits) for similar preset; EE2 relied on pseudo for starting ticks, without it nothing is ticked.
- Unticked stat filters omitted from query (EE2 sends `disabled:true`). Non-finite min/max dropped.
- Default status `securable` (EE2 default); phase text said "online" - configurable via `listingType`.
- Directory `src/trade-query/` instead of `src/query-builder/` (ownership).

## Unresolved questions
1. Should weapon/armour property filters (DPS/AR/ES, EE2 pseudo/item-property) be pulled into MVP? Without them weapon/armour/waystone searches cannot filter by base stats.
2. Listing status default: `securable` (EE2) vs `online`? 
3. Manual cross-check of one built query against trade2 site (phase 05 step 7) still pending; needs browser devtools copy.
4. Rust `price_lookup` currently returns None for "Unique"/"Gem" keys; confirm key names when those overviews are added.
5. Fixtures: please add in-game copies for missing categories; data lags EE2 fixtures for Tablets (refresh data from EE2 when updating).
