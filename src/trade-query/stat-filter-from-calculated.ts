/**
 * Convert one summed stat (`StatCalculated`) into a `StatFilter` with the EE2
 * default roll window (percent of roll, clamped to the item's roll bounds).
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-stat-filters.ts `calculatedStatToFilter`. See NOTICE.
 *
 * Dropped PoE1-only tags (eldritch, delve, incursion, synthesised, oils).
 */
import { StatBetter } from "../assets/data";
import {
  ModifierType,
  statSourcesTotal,
  translateStatWithRoll,
  type StatCalculated,
} from "../parser/modifiers";
import { ItemRarity, type ParsedItem } from "../parser/parsed-item";
import { FilterTag, type StatFilter } from "./filter-interfaces";
import {
  effectivePercent,
  filterAdjustmentForNegate,
  filterFillMinMax,
  hideNotVariableStat,
} from "./stat-roll-window";
import { percentRoll, percentRollDelta, roundRoll } from "./filter-util";

export function calculatedStatToFilter(
  calc: StatCalculated,
  percent: number,
  item: ParsedItem,
  disabled: boolean = true,
): StatFilter {
  const { stat, sources, type } = calc;
  const tradeType = type === ModifierType.AddedAugment ? ModifierType.Augment : type;
  const roll = statSourcesTotal(sources, "sum");
  const translation = translateStatWithRoll(calc, roll);

  let filter: StatFilter;
  if (stat.trade.option) {
    filter = {
      tradeId: stat.trade.ids[tradeType],
      statRef: stat.ref,
      text: roll?.option === roll?.value ? sources[0].stat.translation.string : translation.string,
      tag: type === ModifierType.Enchant ? FilterTag.Enchant : FilterTag.Variant,
      sources,
      option: { value: sources[0].contributes!.option! },
      disabled: false,
    };
  } else {
    filter = {
      tradeId: stat.trade.ids[tradeType],
      statRef: stat.ref,
      text: translation.string,
      tag: type as unknown as FilterTag,
      sources,
      roll: undefined,
      disabled,
    };
  }

  adjustTag(filter, calc, item);

  if (roll && (!filter.option || roll.option !== roll.value)) {
    let goodness: number | undefined;
    if (stat.better !== StatBetter.NotComparable) {
      goodness = roll.min === roll.max ? 1 : (roll.value - roll.min) / (roll.max - roll.min);
      if (stat.better === StatBetter.NegativeRoll && roll.min !== roll.max) goodness = 1 - goodness;
    }
    percent = effectivePercent(calc, roll, percent, item);

    const dp =
      stat.dp || sources.some((s) => s.stat.stat.ref === stat.ref && s.stat.roll!.dp) || false;
    const filterBounds = {
      min: percentRoll(roll.min, -0, Math.floor, dp),
      max: percentRoll(roll.max, +0, Math.ceil, dp),
    };
    const filterDefault =
      stat.better === StatBetter.NotComparable
        ? { min: roll.value, max: roll.value }
        : item.rarity === ItemRarity.Unique
          ? {
              min: percentRollDelta(roll.value, roll.max - roll.min, -percent, Math.floor, dp),
              max: percentRollDelta(roll.value, roll.max - roll.min, +percent, Math.ceil, dp),
            }
          : {
              min: percentRoll(roll.value, -percent, Math.floor, dp),
              max: percentRoll(roll.value, +percent, Math.ceil, dp),
            };
    filterDefault.min = Math.max(filterDefault.min, filterBounds.min);
    filterDefault.max = Math.min(filterDefault.max, filterBounds.max);

    filter.roll = {
      value: roundRoll(roll.value, dp),
      min: undefined,
      max: undefined,
      default: filterDefault,
      bounds:
        item.rarity === ItemRarity.Unique &&
        roll.min !== roll.max &&
        stat.better !== StatBetter.NotComparable
          ? filterBounds
          : undefined,
      dp,
      isNegated: false,
      tradeInvert: stat.trade.inverted,
      goodness,
    };

    const usedBetter =
      stat.trade.ids.pseudo?.length === 1 && stat.trade.ids.pseudo[0] === "item.reload_time"
        ? StatBetter.NegativeRoll
        : stat.better;
    filterFillMinMax(filter.roll, usedBetter);
    if (translation.negate) filterAdjustmentForNegate(filter.roll);
  }

  hideNotVariableStat(filter, item);
  return filter;
}

function adjustTag(filter: StatFilter, calc: StatCalculated, item: ParsedItem) {
  const { sources, type } = calc;
  if (type === ModifierType.Implicit) {
    const fixed = item.info.unique?.fixedStats;
    if (
      item.info.unique?.base.startsWith("Runemastered") &&
      fixed &&
      !fixed.includes(filter.statRef)
    ) {
      filter.tag = FilterTag.Variant;
    }
  } else if (type === ModifierType.Explicit) {
    if (
      item.rarity === ItemRarity.Unique &&
      sources.some((s) => s.modifier.info.generation === "mutated")
    ) {
      filter.tag = FilterTag.Mutated;
    }
    const fixed = item.info.unique?.fixedStats;
    if (fixed && !fixed.includes(filter.statRef)) filter.tag = FilterTag.Variant;
  } else if (type === ModifierType.Enchant) {
    if (sources.some((s) => s.modifier.info.generation === "corrupted")) {
      filter.tag = FilterTag.Corrupted;
    }
  }
}
