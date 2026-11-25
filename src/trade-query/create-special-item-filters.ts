/**
 * Item filters for gems, uncut gems and trials + bracket helpers.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-item-filters.ts. See NOTICE. EN only: trade names are refNames.
 */
import { ITEM_BY_REF } from "../assets/data";
import type { ParsedItem } from "../parser/parsed-item";
import type { ItemFilters } from "./filter-interfaces";

export const SPECIAL_SUPPORT_GEM = ["Empower Support", "Enlighten Support", "Enhance Support"];

export function createGemFilters(item: ParsedItem, filters: ItemFilters) {
  if (!item.info.gem!.transfigured) {
    filters.searchExact = { baseType: item.info.name, baseTypeTrade: item.info.refName };
  } else {
    const normalGem = ITEM_BY_REF("GEM", item.info.gem!.normalVariant!)![0];
    filters.searchExact = { baseType: item.info.name, baseTypeTrade: normalGem.refName };
    filters.discriminator = { trade: item.info.tradeDisc! };
  }

  filters.corrupted = { value: item.isCorrupted };

  if (item.info.gem!.awakened) {
    filters.gemLevel = { value: item.gemLevel!, disabled: item.gemLevel! < 5 };
    if (item.isCorrupted && item.quality) {
      filters.quality = { value: item.quality, disabled: item.quality < 20 };
    }
    return filters;
  }

  if (SPECIAL_SUPPORT_GEM.includes(item.info.refName)) {
    filters.gemLevel = { value: item.gemLevel!, disabled: item.gemLevel! < 3 };
    if (item.isCorrupted && item.quality) {
      filters.quality = { value: item.quality, disabled: true };
    }
    return filters;
  }

  if (item.gemSockets) {
    filters.socketNumber = {
      value: item.gemSockets.number,
      disabled: item.gemSockets.number < 3,
    };
  }
  if (item.quality) {
    filters.quality = { value: item.quality, disabled: item.quality < 16 };
  }
  filters.gemLevel = { value: item.gemLevel!, disabled: item.gemLevel! < 19 };
  return filters;
}

export function createUncutGemFilters(item: ParsedItem, filters: ItemFilters) {
  const normalGem = ITEM_BY_REF("ITEM", item.info.refName)![0];
  filters.searchExact = { baseType: item.info.name, baseTypeTrade: normalGem.refName };
  const range = item.gemLevel! < 18 && item.info.refName !== "Uncut Support Gem" ? 1 : 0;

  filters.gemLevel = { value: item.gemLevel! - range, disabled: false };
  if (range) {
    filters.gemLevel.max = item.gemLevel! + range;
  }
  return filters;
}

export function createTrialsFilters(item: ParsedItem, filters: ItemFilters) {
  const refName = item.info.refName;
  filters.searchExact = { baseType: item.info.name, baseTypeTrade: refName };
  filters.awardedAscendancyPoints = {
    value: ascendancyPointsByAreaLevel(refName, item.areaLevel!),
    disabled: false,
  };
  filters.areaLevel = { value: item.areaLevel!, disabled: false };

  if (refName === "Inscribed Ultimatum" && item.trials?.ultimatumHint) {
    filters.ultimatumHint = { value: item.trials.ultimatumHint, disabled: true };
  }
  return filters;
}

const ASCENDANCY_POINTS: Record<string, Record<number, number>> = {
  "Inscribed Ultimatum": { 1: 1, 2: 60, 3: 75 },
  "Djinn Barya": { 1: 1, 2: 45, 3: 60, 4: 75 },
};

export function areaLevelByAscendancyPoints(refName: string, points: number) {
  if (!(refName in ASCENDANCY_POINTS)) return 0;
  const maxPossiblePoints = refName === "Inscribed Ultimatum" ? 3 : 4;
  if (points < 1) return 1;
  if (points > maxPossiblePoints) return 75;
  return ASCENDANCY_POINTS[refName][points];
}

export function ascendancyPointsByAreaLevel(refName: string, areaLevel: number) {
  if (!(refName in ASCENDANCY_POINTS)) return 0;
  const maxPossiblePoints = refName === "Inscribed Ultimatum" ? 3 : 4;
  if (areaLevel < 1) return 1;
  if (areaLevel > 80) return maxPossiblePoints;
  for (let i = maxPossiblePoints; i >= 1; i--) {
    if (areaLevel >= ASCENDANCY_POINTS[refName][i]) return i;
  }
  return 1;
}
