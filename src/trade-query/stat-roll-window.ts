/**
 * Roll-window helpers for stat filters (percent window, min/max fill, negation,
 * constant-roll hiding). Ported from Exiled Exchange 2 (MIT, (c) Alexander
 * Drozdov) filters/create-stat-filters.ts. See NOTICE.
 */
import { StatBetter } from "../assets/data";
import { ItemCategory } from "../parser/meta";
import { ModifierType, type StatCalculated, type StatRoll } from "../parser/modifiers";
import { ItemRarity, itemIsModifiable, type ParsedItem } from "../parser/parsed-item";
import { FilterTag, type StatFilter, type StatFilterRoll } from "./filter-interfaces";
import { percentRoll, roundRoll } from "./filter-util";

/** Percent window actually applied: 0 for fixed/perfect rolls, else `percent`. */
export function effectivePercent(
  calc: StatCalculated,
  roll: { value: number; min: number; max: number },
  percent: number,
  item: ParsedItem,
): number {
  if (
    (item.rarity === ItemRarity.Magic && (item.isUnmodifiable || !itemIsModifiable(item))) ||
    calc.stat.ref === "Has # Charm Slot"
  ) {
    return 0;
  }
  if (
    item.rarity === ItemRarity.Unique ||
    (item.rarity === ItemRarity.Magic &&
      (item.category === ItemCategory.Jewel || item.category === ItemCategory.Tablet)) ||
    calc.sources.some(
      ({ modifier }) => modifier.info.tier === 1 && modifier.info.type === ModifierType.Fractured,
    )
  ) {
    const perfectRoll =
      (calc.stat.better === StatBetter.PositiveRoll && roll.value >= roll.max) ||
      (calc.stat.better === StatBetter.NegativeRoll && roll.value <= roll.min);
    if (perfectRoll) return 0;
  }
  return percent;
}

export function hideNotVariableStat(filter: StatFilter, item: ParsedItem) {
  if (item.rarity !== ItemRarity.Unique) return;
  if (filter.tag === FilterTag.Implicit && item.category === ItemCategory.Jewel) return;
  if (
    (filter.tag !== FilterTag.Implicit &&
      filter.tag !== FilterTag.Explicit &&
      filter.tag !== FilterTag.Pseudo) ||
    (filter.tag === FilterTag.Pseudo &&
      filter.sources.some((s) => s.modifier.info.type === ModifierType.Enchant))
  ) {
    return;
  }
  if (filter.statRef === "# uses remaining") return;

  if (!filter.roll) {
    filter.hidden = "filters.hide_const_roll";
  } else if (!filter.roll.bounds) {
    filter.roll.min = undefined;
    filter.roll.max = undefined;
    filter.hidden = "filters.hide_const_roll";
  }
}

export function filterFillMinMax(roll: StatFilterRoll, better: StatBetter) {
  switch (better) {
    case StatBetter.PositiveRoll:
      roll.min = roll.default.min;
      break;
    case StatBetter.NegativeRoll:
      roll.max = roll.default.max;
      break;
    case StatBetter.NotComparable:
      roll.min = roll.default.min;
      roll.max = roll.default.max;
      break;
  }
}

export function filterAdjustmentForNegate(roll: StatFilterRoll) {
  roll.tradeInvert = !roll.tradeInvert;
  roll.isNegated = true;
  const swap = JSON.parse(JSON.stringify(roll)) as StatFilterRoll;

  if (swap.bounds && roll.bounds) {
    roll.bounds.min = -1 * swap.bounds.max;
    roll.bounds.max = -1 * swap.bounds.min;
  }
  roll.default.min = -1 * swap.default.max;
  roll.default.max = -1 * swap.default.min;
  roll.value = -1 * swap.value;
  roll.min = typeof swap.max === "number" ? -1 * swap.max : undefined;
  roll.max = typeof swap.min === "number" ? -1 * swap.min : undefined;
}

/**
 * Roll window for a roll that is not backed by a stat (per-element DPS in the
 * Elemental DPS filter). Ported from EE2 `shortRollToFilter`.
 */
export function shortRollToFilter(
  roll: StatRoll,
  percent: number,
  item: ParsedItem,
): StatFilterRoll {
  const dp = false; // only used for elemental rolls
  const filterBounds = {
    min: percentRoll(roll.min, -0, Math.floor, dp),
    max: percentRoll(roll.max, +0, Math.ceil, dp),
  };
  const filterDefault = {
    min: Math.max(percentRoll(roll.value, -percent, Math.floor, dp), filterBounds.min),
    max: Math.min(percentRoll(roll.value, +percent, Math.ceil, dp), filterBounds.max),
  };
  const filterRoll: StatFilterRoll = {
    value: roundRoll(roll.value, dp),
    min: undefined,
    max: undefined,
    default: filterDefault,
    bounds: item.rarity === ItemRarity.Unique && roll.min !== roll.max ? filterBounds : undefined,
    dp,
    isNegated: false, // elemental rolls are never negated
    tradeInvert: false,
  };
  filterFillMinMax(filterRoll, StatBetter.PositiveRoll);
  return filterRoll;
}
