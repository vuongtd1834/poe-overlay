/**
 * Default filter preset for an item (EE2 picks "exact" for bases/finished
 * items and "similar" otherwise). Ported from Exiled Exchange 2 (MIT,
 * (c) Alexander Drozdov) filters/create-presets.ts. See NOTICE.
 *
 * MVP: a single default preset. EE2's extra "base item" preset, logbook area
 * presets and unique presets (Mageblood is PoE1-only) are not ported.
 */
import { ItemCategory } from "../parser/meta";
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import { createItemFilters, type ItemFilterOptions } from "./create-item-filters";
import {
  createExactStatFilters,
  initUiModFilters,
  type StatFilterOptions,
} from "./create-stat-filters";
import type { FilterPreset } from "./filter-interfaces";

export interface PresetOptions
  extends Partial<Omit<ItemFilterOptions, "league" | "exact">>, Partial<StatFilterOptions> {
  league: string;
}

/** EE2 defaults (PriceCheckWidget). */
const DEFAULTS = {
  currency: undefined,
  listingType: "securable",
  collapseListings: "api",
  activateStockFilter: false,
  searchStatRange: 10,
  defaultAllSelected: false,
} as const;

const EXACT_ONLY_CATEGORIES = new Set<ItemCategory | undefined>([
  ItemCategory.Flask,
  ItemCategory.Relic,
  ItemCategory.Tincture,
  ItemCategory.MemoryLine,
  ItemCategory.Tablet,
  ItemCategory.Wombgift,
]);

function wantsExactPreset(item: ParsedItem): boolean {
  return (
    item.isUnidentified ||
    item.rarity === ItemRarity.Normal ||
    (!item.info.craftable && item.rarity !== ItemRarity.Unique) ||
    (EXACT_ONLY_CATEGORIES.has(item.category) && item.rarity !== ItemRarity.Unique) ||
    (item.category === ItemCategory.Currency && !!item.trials?.numberOfTrials)
  );
}

export function createDefaultPreset(item: ParsedItem, options: PresetOptions): FilterPreset {
  const opts = { ...DEFAULTS, ...stripUndefined(options) };
  if (wantsExactPreset(item)) {
    return {
      id: "filters.preset_exact",
      filters: createItemFilters(item, { ...opts, exact: true }),
      stats: createExactStatFilters(item, item.statsByType, opts),
    };
  }
  return {
    id: "filters.preset_pseudo",
    filters: createItemFilters(item, { ...opts, exact: false }),
    stats: initUiModFilters(item, opts),
  };
}

function stripUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}
