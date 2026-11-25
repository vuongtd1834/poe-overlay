# Phase 05 — Port query-builder / filters + tests

## Context Links
- EE2: renderer/src/web/price-check/filters/{create-item-filters,create-stat-filters,create-unique-filters,create-presets,interfaces,common,util,fill-augments}.ts
- EE2: renderer/src/web/price-check/trade/pathofexile-trade.ts (query JSON building)
- Phase 04 ParsedItem

## Overview
- Priority: P1 | Status: completed | Effort: 8h
- `createFilters(item) -> FilterState` (EE2 default pre-ticks) and `buildTradeQuery(item, filters) -> TradeQuery` (trade2 JSON). Pure TS, snapshot tests.

## Key Insights
- EE2 filters use Vue `ref`/reactive objects for UI binding -> port as plain immutable objects; React state owns mutation (reducer in phase 08).
- `filters/pseudo/` OUT of MVP scope (no pseudo stats) — stub `pseudo: []`, note TODO in code.
- Routing rule (spec D8): `priceSource(item)` -> `aggregator` for currency/unique(unrolled-irrelevant)/gem, `trade` for rare/magic/waystone/jewel; unique with rolled mods offers both.
- Preset logic (create-presets) may include bulk/exchange presets — keep only "exact/default" item preset.

## Requirements
- Functional: filters for base type, item level, quality, sockets/rune slots, corrupted, rarity, explicit/implicit/enchant/rune mods with min/max (EE2 default % of roll), waystone tier, gem level/quality; status=`online` (securable default per EE2); sort price asc.
- Non-functional: deterministic JSON (stable key order) for cache hashing; <200 LOC/file.

## Architecture
```
src/query-builder/
  index.ts                     // buildTradeQuery, createFilters, priceSource
  filter-interfaces.ts         // from interfaces.ts
  filter-common.ts, filter-util.ts
  create-item-filters.ts
  create-stat-filters.ts       // default pre-tick heuristics (EE2 defaults)
  create-unique-filters.ts
  create-presets.ts            // single default preset
  fill-augments.ts
  trade-query-builder.ts       // filters -> trade2 JSON (from pathofexile-trade.ts)
  price-source-router.ts       // aggregator vs trade
  __tests__/*.test.ts (+ snapshots using phase-04 fixtures)
```

## Related Code Files
Create: above. Modify: none (phase 04 fixtures reused). Delete: none.

## Implementation Steps
1. Port interfaces/common/util first; remove Vue types.
2. Port create-stat-filters w/ EE2 default ticks & roll percentages.
3. Port item/unique filters, fill-augments, presets (default only).
4. Port query-JSON portion of pathofexile-trade.ts -> trade-query-builder.ts (no HTTP — HTTP is Rust).
5. price-source-router: map category/rarity to source.
6. Tests: snapshot query per trade fixture; unticked mod excluded; min/max edits reflected; corrupted flag; waystone tier; router table test.
7. Cross-check one built query manually against trade2 site query format (copy from browser devtools once, not automated).

## Todo List
- [x] port interfaces/common/util
- [x] stat filters + EE2 pre-ticks
- [x] item/unique filters, augments, preset
- [x] trade-query-builder
- [x] price-source-router
- [x] snapshot + unit tests
- [ ] manual format cross-check (needs a real trade2 browser query; user to compare once)

## Success Criteria
- Snapshots stable for all trade fixtures; router covers all categories; no vue import; tests green.

## Risk Assessment
- EE2 query builder entangled with HTTP/caching -> split pure JSON part only.
- Stat IDs mismatched with current trade2 -> data from same EE2 SHA as phase 04.

## Security Considerations
- Query built only from parsed item + user filter input (numbers validated, no free text injection beyond JSON).

## Next Steps
- Phase 08 FilterPanel binds FilterState; Search -> `trade_search` command.

## Implementation Notes (completed 2026-11-25)
- Directory is `src/trade-query/` (owned dir), not `src/query-builder/`. API: `createDefaultPreset(item,{league,...})`, `buildTradeQuery(item,preset)`, `routePriceSource(item)` -> `{source: aggregator|trade|both, categoryKey, lookupName}`, `stableStringify`.
- Not ported: pseudo stats (item-property filters added later, see Addendum) -> `pseudo-filters-stub.ts` hook; `fill-augments` (item-editor what-if, AppConfig coupled); unique presets (Mageblood only); EE2 extra "base item" preset; PoE1-only item branches.
- Deviation: similar-item preset adds `applyDefaultTicks` (magic: all explicits; rare: T1/T2 explicits) because EE2 relies on pseudo stats for initial ticks.
- Unticked stat filters are omitted from the query (EE2 sends them with `disabled:true`).
- Default listing status = EE2 default `securable` (override via `listingType`).

## Addendum: property filters (done 2026-11-25)
- [x] Port `propAt20Quality` / `calcPropBounds` into `src/parser/calc-q20.ts`
- [x] `item-property-to-filter.ts` (propToFilter), `armour-property-filters.ts`, `weapon-property-filters.ts` (+ `weapon-elemental-property-filters.ts`), `map-property-filters.ts`, `item-property-filters.ts` (filterItemProp, folded stats removed)
- [x] `shortRollToFilter` in `stat-roll-window.ts`; `ItemIsElementalModifier`, `ELEMENTAL_INFO_KEYS`, `additionalInfo.elementalInfo` in `filter-interfaces.ts`
- [x] `trade-query-property-filters.ts`: item.* -> `equipment_filters` (ar/ev/es/ward/block/dps/pdps/edps/crit/aps/spirit/reload_time) + `map_filters` (min only)
- [x] Wired into `initUiModFilters` (similar preset); EE2 default ticks kept
- [x] Tests: `item-property-filters.test.ts` (13) + 9 snapshots updated deliberately
- [x] lint / typecheck / test green (168 tests; 258 total in repo at 2026-11-26)
- [x] equipment/map filter ids live-verified against trade2 `/data/filters` (2026-11-26)
- [ ] Still open: pseudo totals (resistances etc.) stubbed in `pseudo-filters-stub.ts`
- Note: `misc_filters`/`req_filters` ids verified live 2026-11-26 (review L7 resolved, `ultimatum_hint` kept)
