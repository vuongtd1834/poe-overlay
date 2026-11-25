/**
 * Public trade-query API (pure TS, no HTTP):
 *  - `createDefaultPreset(item, { league, ... })` -> filter state (EE2 pre-ticks)
 *  - `buildTradeQuery(item, preset)`               -> trade2 search JSON
 *  - `routePriceSource(item)`                      -> aggregator | trade | both
 */
export { createDefaultPreset, type PresetOptions } from "./create-presets";
export { buildTradeQuery } from "./trade-query-builder";
export { routePriceSource, type PriceRoute, type PriceSource } from "./price-source-router";
export type { TradeQuery } from "./trade-query-types";
export type {
  FilterPreset,
  ItemFilters,
  StatFilter,
  StatFilterRoll,
  FilterNumeric,
} from "./filter-interfaces";
export {
  FilterTag,
  ItemIsElementalModifier,
  ItemHasEmptyModifier,
  ELEMENTAL_INFO_KEYS,
} from "./filter-interfaces";
