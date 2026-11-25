# Implementation report: EE2 item-property filters (2026-11-25)

Status: done. `pnpm lint`, `pnpm typecheck`, `pnpm test` green (168 tests, 9 files; was 156).

## Ported (EE2 cca30662, MIT, headers + NOTICE)
- `src/parser/calc-q20.ts`: + `propAt20Quality`, `calcPropBounds` (q20 uses max(20, quality) only when item modifiable).
- `src/trade-query/`: `item-property-to-filter.ts` (propToFilter, mulRoll/addRoll), `armour-property-filters.ts` (AR/EV/ES at q20, block, runic ward), `weapon-property-filters.ts` + `weapon-elemental-property-filters.ts` (total/phys/ele DPS, aps, crit, reload, spirit), `map-property-filters.ts` (waystone), `item-property-filters.ts` (`filterItemProp`; removes folded mods from mod list), `trade-query-property-filters.ts` (item.* -> trade2), `shortRollToFilter` in `stat-roll-window.ts`.
- Wired in `initUiModFilters` (similar preset) only, like EE2 (exact preset has none).
- Trade mapping: armour/evasion/es/ward/block/dps/pdps/edps/crit/aps/spirit/reload_time -> `equipment_filters.filters.{ar,ev,es,ward,block,dps,pdps,edps,crit,aps,spirit,reload_time}` min+max; waystone -> `map_filters.filters.{map_revives,map_packsize,map_magic_monsters,map_rare_monsters,map_bonus,map_iir,map_gold}` min only (EE2 FIXME). Elemental DPS restricted to an element -> `not` stat group of other elements' flat-damage ids.

## Default ticks (EE2)
Armour: AR/EV/ES ticked; block/ward off. Weapon: total DPS ticked; phys DPS ticked only for pdps categories and >=67% phys share (else hidden); elemental DPS ticked unless <15% share (then hidden); aps/crit/reload off; spirit ticked. Waystone: all off. Existing explicit T1/T2 pre-ticks unchanged. Listing default stays `securable`.

## FilterState / UI contract
Existing `StatFilter` (`preset.stats[]`) carries property rows; identify by `tag === FilterTag.Property` (value `"property"`) and `tradeId[0]` starting `item.`. Render like stat rows (checkbox `disabled`, `roll.min/max` inputs, `text` = e.g. "Armour: #", `hidden` = i18n-ish key, skip when set). New/exported from `src/trade-query`:
- `enum ItemIsElementalModifier { Any=0, Fire=1, Cold=2, Lightning=3 }`; `StatFilter.option?: {value:number}` on `item.elemental_dps` row = selected element (mutable by UI).
- `StatFilter.additionalInfo?.elementalInfo?: Record<string, StatFilterRoll>` keyed by `ELEMENTAL_INFO_KEYS[ItemIsElementalModifier.X]` (`"item.elemental_dps"` | `"item.has_elemental_fire_affix"` | `..._cold_affix` | `..._lightning_affix`). When user picks an element, UI should copy that entry's values into `roll` (as EE2 FilterModifierItemIsElemental.vue) and set `option.value`.
- Exported also: `FilterTag`, `ItemHasEmptyModifier`, `ELEMENTAL_INFO_KEYS`.
- Property ids: item.armour, item.evasion_rating, item.energy_shield, item.block, item.runic_ward, item.total_dps, item.physical_dps, item.elemental_dps, item.aps, item.crit, item.reload_time, item.spirit, item.map_*.
- Builder unchanged signature: `buildTradeQuery(item, preset)`.

## Tests
New `__tests__/item-property-filters.test.ts` (13): bow DPS ticks/min mapping, aps/crit tick, folded mods not duplicated, reload max-only, phys/ele hide rules, element NOT group, spirit, armour q20 (+ unit propAt20Quality 1000 -> 1200), waystone off-by-default + min-only mapping. 9 snapshots updated (all weapon/armour fixtures; diffs reviewed: only added `equipment_filters` ar/dps/pdps/edps/spirit mins; waystone snapshots unchanged because rows default off). 3 existing behaviour tests adjusted to exclude `item.*` rows / use `rare-with-implicit`.

## Deviations
- Dropped PoE1-only `filterBasePercentile` (Emperor's Vigilance) and unused `ItemIsElementalModifier` index trick: elementalInfo keyed by named constant array instead of `INTERNAL_TRADE_IDS[12..15]`.
- `item.base_percentile` stays in INTERNAL_TRADE_IDS list but is never produced.
- EE2 quirk kept: monster rarity reuses `item.map_rare_monsters`, effectiveness reuses `item.map_magic_monsters` (duplicate ids on a waystone row pair; last write wins if both ticked).
- `filter-interfaces.ts` is 205 LOC (type file).

## Unresolved
1. Real trade2 cross-check of `equipment_filters` keys (ar/ev/es/ward/spirit/reload_time/block) and `map_filters` keys (EE2-era names) against live site not done; no network/devtools here.
2. Pure `pseudo.*` totals (resistances etc.) still stubbed in `pseudo-filters-stub.ts`.
3. Fixtures lack a hybrid armour (AR+ES) and a shield with block; those branches are covered only by shared code paths.
