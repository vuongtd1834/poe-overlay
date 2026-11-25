/**
 * Wrap an item property (armour, DPS, map mod...) as a `StatFilter` tagged
 * `Property`, with the same roll window logic as real stats.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/pseudo/item-property.ts `propToFilter`. See NOTICE.
 */
import { StatBetter } from "../assets/data";
import { ModifierType, type StatRoll, type StatSource } from "../parser/modifiers";
import { calculatedStatToFilter } from "./stat-filter-from-calculated";
import {
  FilterTag,
  type FiltersCreationContext,
  type StatFilter,
  type StatFilterRoll,
} from "./filter-interfaces";

export interface PropFilterOptions {
  ref: string;
  tradeId: string;
  roll: StatRoll;
  sources: StatSource[];
  dp?: boolean;
  disabled?: StatFilter["disabled"];
  hidden?: StatFilter["hidden"];
  option?: StatFilter["option"];
}

export function propToFilter(opts: PropFilterOptions, ctx: FiltersCreationContext): StatFilter {
  const stat = {
    ref: opts.ref,
    matchers: [{ string: opts.ref }],
    trade: { ids: { pseudo: [opts.tradeId] } },
    better: StatBetter.PositiveRoll,
  };
  const filter = calculatedStatToFilter(
    {
      stat,
      type: ModifierType.Pseudo,
      sources: [
        {
          modifier: { info: { type: ModifierType.Pseudo, tags: [] }, stats: [] },
          stat: {
            stat,
            translation: stat.matchers[0],
            roll: { dp: opts.dp ?? false, unscalable: false, ...opts.roll },
          },
          contributes: opts.roll,
        },
      ],
    },
    ctx.searchInRange,
    ctx.item,
  );

  filter.tag = FilterTag.Property;
  filter.sources = opts.sources;
  if (opts.disabled != null) filter.disabled = opts.disabled;
  if (opts.hidden != null) filter.hidden = opts.hidden;
  if (opts.option != null) filter.option = opts.option;
  return filter;
}

/** Multiply two rolls component-wise (e.g. damage * attacks-per-second). */
export function mulRoll(a: StatRoll, b: StatRoll): StatRoll {
  return { value: a.value * b.value, min: a.min * b.min, max: a.max * b.max };
}

export function addRoll(a: StatRoll, b: StatRoll): StatRoll {
  return { value: a.value + b.value, min: a.min + b.min, max: a.max + b.max };
}

export type { StatFilterRoll };
