/**
 * Quality / corrupted+rarity / item-level sections of the default item filters.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-item-filters.ts. See NOTICE.
 */
import { ItemCategory } from "../parser/meta";
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import { maxUsefulItemLevel } from "./filter-common";
import type { ItemFilters } from "./filter-interfaces";
import type { ItemFilterOptions } from "./create-item-filters";
import { CATEGORIES_WITH_USEFUL_QUALITY } from "./item-filter-constants";

export function applyQuality(item: ParsedItem, filters: ItemFilters) {
  if (!item.quality) return;
  if (item.quality >= 20 && item.category === ItemCategory.Flask) {
    // show if 20 but only enable if greater than 20
    filters.quality = { value: item.quality, disabled: item.quality <= 20 };
  } else if (
    // exceptional quality for non-flasks (most are 20 anyway)
    item.quality > 20 &&
    item.category &&
    CATEGORIES_WITH_USEFUL_QUALITY.has(item.category)
  ) {
    // rare: most of the craft is likely already done, so off by default
    filters.quality = { value: item.quality, disabled: item.rarity === ItemRarity.Rare };
  } else if (item.category === ItemCategory.Charm) {
    filters.quality = { value: item.quality, disabled: item.quality < 10 };
  }
}

export function applyCorruptedAndRarity(
  item: ParsedItem,
  filters: ItemFilters,
  opts: ItemFilterOptions,
) {
  const forAdornedJewel =
    item.rarity === ItemRarity.Magic &&
    (item.category === ItemCategory.Jewel || item.category === ItemCategory.AbyssJewel);

  if (
    !item.isUnmodifiable &&
    // waystones: a corrupted one with the right mods is fine for the buyer
    item.category !== ItemCategory.Map &&
    item.rarity !== undefined
  ) {
    filters.corrupted = { value: item.isCorrupted, exact: forAdornedJewel };
  }

  if (forAdornedJewel) {
    filters.rarity = { value: "magic" };
  } else if (
    item.rarity === ItemRarity.Normal &&
    item.info.refName !== "Idol of Estazunti" &&
    opts.exact
  ) {
    filters.rarity = { value: "normal" }; // chance orbs only work on normal items
  } else if (
    item.rarity === ItemRarity.Magic &&
    opts.exact &&
    item.category !== ItemCategory.Tablet // tablets compare against rare ones
  ) {
    filters.rarity = { value: "magic" };
  } else if (
    item.rarity === ItemRarity.Normal ||
    item.rarity === ItemRarity.Magic ||
    item.rarity === ItemRarity.Rare
  ) {
    filters.rarity = { value: "nonunique" };
  }
}

export function applyItemLevel(item: ParsedItem, filters: ItemFilters, opts: ItemFilterOptions) {
  if (!item.itemLevel) return;
  if (
    maxUsefulItemLevel(item.category) !== 1 &&
    item.rarity !== ItemRarity.Unique &&
    item.category !== ItemCategory.Map &&
    item.info.refName !== "Expedition Logbook"
  ) {
    filters.itemLevel = {
      value: Math.min(item.itemLevel, maxUsefulItemLevel(item.category)),
      disabled:
        !opts.exact || item.category === ItemCategory.Flask || item.category === ItemCategory.Charm,
    };
  }
}
