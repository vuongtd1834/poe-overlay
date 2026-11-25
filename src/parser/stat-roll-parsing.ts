/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import type { Stat, StatMatcher } from "../assets/data";
import type { StatString } from "./stat-line-tokenizer";
import type { ParsedStat } from "./stat-translations";

export function parseRoll(
  found: { matcher: StatMatcher; stat: Stat },
  combination: {
    stat: string;
    values: Array<
      Pick<
        {
          roll: number;
          rollStr: string;
          decimal: boolean;
          bounds?: { min: number; max: number };
        },
        "roll" | "bounds" | "decimal"
      >
    >;
  },
  stat: StatString,
): ParsedStat["roll"] {
  let legacyStatRolls = false;

  if (found.matcher.negate) {
    for (const stat of combination.values) {
      stat.roll *= -1;
      if (stat.bounds) {
        stat.bounds.min *= -1;
        stat.bounds.max *= -1;
      }
    }
  }

  if (found.stat.ref === "# uses remaining") {
    const uses = combination.values[0];
    uses.bounds = {
      min: 1,
      max: uses.bounds?.max ?? uses.roll,
    };
  }

  for (const stat of combination.values) {
    if (!stat.bounds) continue;

    if (stat.bounds.min > stat.bounds.max) {
      // some stats granted by legacy Modifiers (not legacy rolls)
      // can have same stat translations as granted by new Modifiers
      // but swapped translation strings for positive and negative rolls
      stat.bounds = {
        max: stat.bounds.min,
        min: stat.bounds.max,
      };
      // don't consider them as a legacy rolls
    }

    if (stat.roll > stat.bounds.max) {
      stat.bounds.max = stat.roll;
      legacyStatRolls = true;
    }
    if (stat.roll < stat.bounds.min) {
      stat.bounds.min = stat.roll;
      legacyStatRolls = true;
    }
  }

  if (!combination.values.length && found.matcher.value) {
    combination.values = [
      {
        roll: found.matcher.value,
        decimal: false,
        bounds: {
          min: found.matcher.value,
          max: found.matcher.value,
        },
      },
    ];
  }

  if (!combination.values.length) {
    return undefined;
  }

  const roll: {
    unscalable: boolean;
    legacy: true | undefined;
    dp: boolean;
    value: number;
    min: number;
    max: number;
    option?: number;
  } = {
    unscalable: stat.unscalable,
    legacy: legacyStatRolls || undefined,
    dp: found.stat.dp || combination.values.some((stat) => stat.decimal),
    value: getRollOrMinmaxAvg(combination.values.map((stat) => stat.roll)),
    min: getRollOrMinmaxAvg(combination.values.map((stat) => stat.bounds?.min ?? stat.roll)),
    max: getRollOrMinmaxAvg(combination.values.map((stat) => stat.bounds?.max ?? stat.roll)),
    option: found.matcher.value,
  };
  return roll;
}

export function getRollOrMinmaxAvg(values: number[]): number {
  if (values.length === 4) {
    return (values[0] + values[1] + values[2] + values[3]) / 4;
  }
  if (values.length === 2) {
    return (values[0] + values[1]) / 2;
  } else {
    return values[0];
  }
}
