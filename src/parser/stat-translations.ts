/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import {
  CLIENT_STRINGS_REF as _$REF,
  STAT_BY_MATCH_STR_V2,
  StatBetter,
  TRADE_STAT_BY_MATCH_STR,
  isStatGroup,
} from "../assets/data";
import type { StatMatcher, Stat, BaseType } from "../assets/data";
import { ModifierType } from "./modifiers";
import { _statPlaceholderGenerator, type StatString } from "./stat-line-tokenizer";
import { parseRoll } from "./stat-roll-parsing";

export { linesToStatStrings } from "./stat-line-tokenizer";
export { getRollOrMinmaxAvg } from "./stat-roll-parsing";
import { resolveStatGroup, type StatResolveContext } from "./stat-group-resolver";
export type { StatResolveContext } from "./stat-group-resolver";

// This file is a little messy and scary,
// but that's how stats translations are parsed :-D

export interface ParsedStat {
  readonly stat: Stat;
  readonly translation: StatMatcher;
  roll?: {
    unscalable: boolean;
    legacy?: true;
    dp: boolean;
    value: number;
    min: number;
    max: number;
    option?: number;
  };
  fromAddedAugment?: BaseType;
}

export function tryParseTranslation(
  stat: StatString,
  modType: ModifierType,
  resolveContext: StatResolveContext = {},
): ParsedStat | undefined {
  let backupParsedStat: ParsedStat | undefined;
  let backupParsedCombination;

  for (const combination of _statPlaceholderGenerator(stat.string)) {
    const found = findAndResolveTranslation({
      matchStr: combination.stat,
      modType: modType,
      ...resolveContext,
      roll: combination.values.length === 1 ? combination.values[0].roll : undefined,
    });
    const realType = modType === ModifierType.AddedAugment ? ModifierType.Augment : modType;
    if (
      !found ||
      ((!found.stat.trade.ids || !(realType in found.stat.trade.ids)) &&
        !found.stat.ref.startsWith(_$REF.GRANTS_SKILL))
    ) {
      if (backupParsedStat) {
        continue;
      }

      backupParsedStat = trySecondaryParseTranslation(combination.stat);
      if (backupParsedStat) {
        backupParsedCombination = combination;
      }
      continue;
    }

    // Modifiers must be upgraded to the new values with a Divine Orb
    const roll = parseRoll(found, combination, stat);

    return {
      stat: found.stat,
      translation: found.matcher,
      roll,
    };
  }
  if (backupParsedStat) {
    backupParsedStat.roll = parseRoll(
      { stat: backupParsedStat.stat, matcher: backupParsedStat.translation },
      backupParsedCombination!,
      stat,
    );
    return backupParsedStat;
  }
}

function trySecondaryParseTranslation(stat: string): ParsedStat | undefined {
  const tradeStat = TRADE_STAT_BY_MATCH_STR(stat);
  if (!tradeStat) return;

  // use naive stat
  const statLine: Stat = {
    ref: stat,
    better: StatBetter.PositiveRoll,
    matchers: [
      {
        string: stat,
      },
    ],
    trade: {
      ids: tradeStat,
    },
  };

  return { stat: statLine, translation: statLine.matchers[0] };
}

interface FindResolveParams extends StatResolveContext {
  matchStr: string;
  modType: ModifierType;
  roll: number | undefined;
}

function findAndResolveTranslation(
  params: FindResolveParams,
): { matcher: StatMatcher; stat: Stat } | undefined {
  const { matchStr } = params;
  const line = STAT_BY_MATCH_STR_V2(matchStr);
  if (!line) return undefined;
  const stat = isStatGroup(line) ? resolveStatGroup(line, params) : line;
  const matcher = stat?.matchers.find((m) => m.string === matchStr || m.advanced === matchStr);
  return stat && matcher ? { stat, matcher } : undefined;
}
