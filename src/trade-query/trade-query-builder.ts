/**
 * FilterPreset -> trade2 search JSON. Pure: no HTTP, no clock, no randomness
 * (HTTP/rate limiting lives in Rust). Ported from Exiled Exchange 2 (MIT,
 * (c) Alexander Drozdov) trade/pathofexile-trade.ts `createTradeRequest`.
 * See NOTICE.
 */
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import type { FilterNumeric, ItemFilters, SearchFilter } from "./filter-interfaces";
import { areaLevelByAscendancyPoints } from "./create-special-item-filters";
import { setIn } from "./query-object-utils";
import { applyStatFilters } from "./trade-query-stat-groups";
import { CATEGORY_TO_TRADE_ID } from "./trade-category-ids";
import type { FilterPreset } from "./filter-interfaces";
import type { TradeQuery } from "./trade-query-types";

const active = (f: FilterNumeric | undefined): f is FilterNumeric => !!f && !f.disabled;

function nameToQuery(name: string, filters: ItemFilters) {
  return filters.discriminator
    ? { discriminator: filters.discriminator.trade, option: name }
    : name;
}

function isPlainRarity(item: ParsedItem) {
  return (
    item.rarity === ItemRarity.Normal ||
    item.rarity === ItemRarity.Magic ||
    item.rarity === ItemRarity.Rare
  );
}

function applySearchTarget(query: TradeQuery["query"], filters: ItemFilters) {
  const search: SearchFilter =
    filters.searchRelaxed && !filters.searchRelaxed.disabled
      ? filters.searchRelaxed
      : filters.searchExact;

  const name = search.nameTrade ?? search.name;
  if (name) query.name = nameToQuery(name, filters);
  const type = search.baseTypeTrade ?? search.baseType;
  if (type) query.type = nameToQuery(type, filters);

  if (search.category) {
    const id = CATEGORY_TO_TRADE_ID.get(search.category);
    if (!id) throw new Error(`Invalid category: ${search.category}`);
    setIn(query.filters, "type_filters.filters.category.option", id);
  }
}

function applyTypeAndEquipmentFilters(query: TradeQuery["query"], filters: ItemFilters) {
  const q = query.filters;
  if (filters.foil && !filters.foil.disabled) {
    setIn(q, "type_filters.filters.rarity.option", "uniquefoil");
  } else if (filters.rarity) {
    setIn(q, "type_filters.filters.rarity.option", filters.rarity.value);
  }
  if (active(filters.itemLevel)) {
    setIn(q, "type_filters.filters.ilvl.min", filters.itemLevel.value);
    if (filters.itemLevel.max) setIn(q, "type_filters.filters.ilvl.max", filters.itemLevel.max);
  }
  if (active(filters.requires?.level)) {
    setIn(q, "req_filters.filters.lvl.max", filters.requires!.level!.value);
  }
  if (active(filters.quality)) setIn(q, "type_filters.filters.quality.min", filters.quality.value);
  if (active(filters.augmentSockets)) {
    setIn(q, "equipment_filters.filters.rune_sockets.min", filters.augmentSockets.value);
  }
  if (active(filters.mapTier)) {
    setIn(q, "map_filters.filters.map_tier.min", filters.mapTier.value);
    setIn(q, "map_filters.filters.map_tier.max", filters.mapTier.value);
  }
  if (filters.ultimatumHint && !filters.ultimatumHint.disabled) {
    setIn(q, "map_filters.filters.ultimatum_hint.option", filters.ultimatumHint.value);
  }
}

function applyMiscFilters(query: TradeQuery["query"], filters: ItemFilters, item: ParsedItem) {
  const q = query.filters;
  if (active(filters.gemLevel)) {
    setIn(q, "misc_filters.filters.gem_level.min", filters.gemLevel.value);
    if (filters.gemLevel.max) setIn(q, "misc_filters.filters.gem_level.max", filters.gemLevel.max);
  }
  if (active(filters.socketNumber)) {
    setIn(q, "misc_filters.filters.gem_sockets.min", filters.socketNumber.value);
  }
  if (active(filters.areaLevel)) {
    // with ascendancy points, a lower area level is worth more: cap with max
    const bound = filters.awardedAscendancyPoints ? "max" : "min";
    setIn(q, `misc_filters.filters.area_level.${bound}`, filters.areaLevel.value);
  }
  if (active(filters.awardedAscendancyPoints)) {
    setIn(
      q,
      "misc_filters.filters.area_level.min",
      areaLevelByAscendancyPoints(item.info.refName, filters.awardedAscendancyPoints.value),
    );
  }
  if (filters.unidentified && !filters.unidentified.disabled) {
    setIn(q, "misc_filters.filters.identified.option", "false");
  }
  if (filters.unidentifiedTier && !filters.unidentifiedTier.disabled) {
    setIn(q, "misc_filters.filters.unidentified_tier.min", filters.unidentifiedTier.value);
  }
  if (
    (filters.corrupted?.value === false || filters.corrupted?.exact) &&
    filters.corrupted &&
    (!filters.sanctified || filters.sanctified.disabled)
  ) {
    setIn(q, "misc_filters.filters.corrupted.option", String(filters.corrupted.value));
  }
  if (filters.fractured?.value === false) {
    setIn(q, "misc_filters.filters.fractured_item.option", "false");
  }
  if (filters.mirrored ? filters.mirrored.disabled : isPlainRarity(item)) {
    setIn(q, "misc_filters.filters.mirrored.option", "false");
  }
  if (filters.sanctified || (filters.corrupted?.value === true && !filters.corrupted?.exact)) {
    if (filters.sanctified?.disabled) setIn(q, "misc_filters.filters.sanctified.option", "false");
  } else if (isPlainRarity(item)) {
    setIn(q, "misc_filters.filters.sanctified.option", "false");
  }
}

/** Build the trade2 search body for the item + (possibly user-edited) preset. */
export function buildTradeQuery(item: ParsedItem, preset: FilterPreset): TradeQuery {
  const { filters, stats } = preset;
  const body: TradeQuery = {
    query: {
      status: { option: filters.trade.listingType },
      stats: [{ type: "and", filters: [] }],
      filters: {},
    },
    sort: { price: "asc" },
  };
  const { query } = body;

  if (filters.trade.currency) {
    setIn(query.filters, "trade_filters.filters.price.option", filters.trade.currency);
  }
  if (filters.trade.collapseListings === "api") {
    setIn(query.filters, "trade_filters.filters.collapse.option", "true");
  }
  if (filters.trade.listed) {
    setIn(query.filters, "trade_filters.filters.indexed.option", filters.trade.listed);
  }

  applySearchTarget(query, filters);
  applyTypeAndEquipmentFilters(query, filters);
  applyMiscFilters(query, filters, item);
  applyStatFilters(query, stats, item);
  return body;
}
