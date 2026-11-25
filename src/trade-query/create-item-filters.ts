/**
 * Default item-level filters (rarity, ilvl, quality, sockets, corrupted, ...).
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-item-filters.ts. See NOTICE.
 *
 * EN only (trade names = refName). Dropped PoE1-only branches: captured beast,
 * invitation, metamorph, heist, Atzoatl/tablet/coffin area levels, sentinel,
 * veiled, cluster jewel brackets, Watcher's Eye / Agnerod level rules.
 */
import { ITEM_BY_REF } from "../assets/data";
import { GEM, ItemCategory } from "../parser/meta";
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import type { ItemFilters, ListingType } from "./filter-interfaces";
import {
  createGemFilters,
  createTrialsFilters,
  createUncutGemFilters,
} from "./create-special-item-filters";
import { CATEGORY_TO_TRADE_ID } from "./trade-category-ids";
import { applyCorruptedAndRarity, applyItemLevel, applyQuality } from "./item-filter-sections";

export { areaLevelByAscendancyPoints } from "./create-special-item-filters";

export interface ItemFilterOptions {
  league: string;
  currency: string | undefined;
  listingType: ListingType | undefined;
  collapseListings: "app" | "api";
  activateStockFilter: boolean;
  /** true = "exact" preset (bases/finished items), false = similar-item search */
  exact: boolean;
}

export function createItemFilters(item: ParsedItem, opts: ItemFilterOptions): ItemFilters {
  const filters: ItemFilters = {
    searchExact: {},
    trade: {
      listingType: opts.listingType ?? "securable",
      listed: undefined,
      currency: opts.currency,
      league: opts.league,
      collapseListings: opts.collapseListings,
    },
  };
  const tradeTag = item.info.tradeTag;

  if (item.category && GEM.has(item.category) && !tradeTag) {
    return createGemFilters(item, filters);
  }
  if (item.category === ItemCategory.UncutGem) {
    return createUncutGemFilters(item, filters);
  }
  if (item.category === ItemCategory.Currency && item.trials) {
    return createTrialsFilters(item, filters);
  }
  if (item.stackSize || tradeTag) {
    filters.stackSize = {
      value: item.stackSize?.value || 1,
      disabled: !(item.stackSize && item.stackSize.value > 1 && opts.activateStockFilter),
    };
  }
  if (
    item.category === ItemCategory.DivinationCard ||
    item.category === ItemCategory.Currency ||
    item.info.refName === "Charged Compass"
  ) {
    filters.searchExact = { baseType: item.info.name, baseTypeTrade: item.info.refName };
    return filters;
  }

  applySearchTarget(item, filters, opts);
  applyQuality(item, filters);

  if (item.gemSockets?.linked) {
    filters.linkedSockets = { value: item.gemSockets.linked, disabled: false };
  }
  if (item.gemSockets?.white) {
    filters.whiteSockets = { value: item.gemSockets.white, disabled: false };
  }
  if (item.augmentSockets?.current) {
    filters.augmentSockets = {
      value: item.augmentSockets.current,
      disabled: item.augmentSockets.current <= item.augmentSockets.normal && !item.isCorrupted,
    };
  }

  if (item.requires && item.rarity === ItemRarity.Rare && !opts.exact) {
    if (
      item.requires.level &&
      item.requires.level <= 75 &&
      item.itemLevel &&
      item.itemLevel <= 75
    ) {
      filters.requires = { level: { value: item.requires.level, disabled: true } };
    }
  }

  applyCorruptedAndRarity(item, filters, opts);

  if (item.isMirrored) filters.mirrored = { disabled: false };
  if (item.isSanctified) filters.sanctified = { disabled: false };
  if (!item.isFractured && opts.exact) filters.fractured = { value: false };
  if (item.isFoil) filters.foil = { disabled: true };
  if (item.influences.length && item.influences.length <= 2) {
    filters.influences = item.influences.map((influence) => ({
      value: influence,
      disabled: !opts.exact,
    }));
  }

  applyItemLevel(item, filters, opts);

  if (item.isUnidentified) {
    if (item.unidentifiedTier) {
      filters.unidentifiedTier = {
        value: item.unidentifiedTier,
        disabled: item.unidentifiedTier < 5,
      };
    } else {
      filters.unidentified = { value: true, disabled: item.rarity !== ItemRarity.Unique };
    }
  }
  return filters;
}

/** name/base search target + waystone tier + relaxed (category) search. */
function applySearchTarget(item: ParsedItem, filters: ItemFilters, opts: ItemFilterOptions) {
  const uniqueBase = () =>
    item.info.unique ? ITEM_BY_REF("ITEM", item.info.unique.base)![0].refName : undefined;

  if (item.category === ItemCategory.Map) {
    if (item.rarity === ItemRarity.Unique && item.info.unique) {
      filters.searchExact = {
        name: item.info.name,
        nameTrade: item.info.refName,
        baseTypeTrade: uniqueBase(),
      };
    } else {
      filters.searchExact = { baseType: item.info.name, baseTypeTrade: item.info.refName };
      filters.searchRelaxed = { category: item.category, disabled: false };
    }
    if (item.mapBlighted) filters.mapBlighted = { value: item.mapBlighted };
    filters.mapTier = { value: item.mapTier!, disabled: false };
  } else if (item.info.refName === "Expedition Logbook") {
    filters.searchExact = { baseType: item.info.name, baseTypeTrade: item.info.refName };
    filters.areaLevel = { value: item.areaLevel!, disabled: false };
  } else if (item.rarity === ItemRarity.Unique && item.info.unique) {
    filters.searchExact = {
      name: item.info.name,
      nameTrade: item.info.refName,
      baseTypeTrade: uniqueBase(),
    };
  } else {
    filters.searchExact = { baseType: item.info.name, baseTypeTrade: item.info.refName };
    if (item.category && CATEGORY_TO_TRADE_ID.has(item.category)) {
      let disabled = opts.exact;
      if (item.category === ItemCategory.SanctumRelic || item.category === ItemCategory.Charm) {
        disabled = false;
      }
      filters.searchRelaxed = { category: item.category, disabled };
    }
  }
}
