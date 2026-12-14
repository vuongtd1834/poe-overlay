/**
 * Picks one stat out of a 1.0 stat group (stats.ndjson "resolve v2") using item context.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/stat-translations.ts
 * `_resolveTranslation`. See NOTICE.
 *
 * Difference from EE2: "trivial-merge" returns a copy instead of mutating the shared stat
 * (EE2 re-parses the ndjson line per lookup; here stats live in memory for the app lifetime).
 */
import { statMatches, type Stat, type StatGroup } from "../assets/data";
import { ARMOUR, WEAPON, type ItemCategory } from "./meta";
import type { ItemRarity } from "./parsed-item";
import type { ModifierType } from "./modifiers";

/** Item context a group may need to choose between its members. */
export interface StatResolveContext {
  itemCategory?: ItemCategory;
  itemRarity?: ItemRarity;
  refName?: string;
}

export interface StatGroupQuery extends StatResolveContext {
  matchStr: string;
  modType: ModifierType;
}

/** Index of the first `test` entry equal to `null` (the group's catch-all member), else -1. */
function fallbackIdx(test: ReadonlyArray<unknown>, idx: number) {
  return idx !== -1 ? idx : test.indexOf(null);
}

export function resolveStatGroup(group: StatGroup, q: StatGroupQuery): Stat | undefined {
  const { resolve, stats } = group;
  const { matchStr, modType, itemCategory, itemRarity, refName } = q;

  // Only members that exist on trade for this mod type can be searched.
  const onTrade = stats.map((st) => modType in st.trade.ids);
  const candidates = stats.filter((_, i) => onTrade[i]);
  if (candidates.length === 1) return candidates[0];

  switch (resolve.strat) {
    case "select": {
      const test = resolve.test.filter((_, i) => onTrade[i]);
      // exact category, then rarity, then the catch-all member
      let idx = test.findIndex((e) => e !== null && categoryMatches(itemCategory, e));
      if (idx === -1) idx = test.findIndex((e) => e !== null && itemRarity === e);
      idx = fallbackIdx(test, idx);
      return idx !== -1 ? candidates[idx] : undefined;
    }
    case "filter": {
      const test = resolve.test.filter((_, i) => onTrade[i]);
      let allowed = test.map((e) => e !== null && categoryMatches(itemCategory, e));
      if (!allowed.some(Boolean)) allowed = test.map((e) => e === null);
      return candidates.find((st, i) => allowed[i] && statMatches(st, matchStr));
    }
    case "only-type": {
      const test = resolve.test.filter((_, i) => onTrade[i]);
      const idx = fallbackIdx(
        test,
        test.findIndex(
          (e) => e !== null && modType in e && categoryMatches(itemCategory, e[modType]),
        ),
      );
      return idx !== -1 ? candidates[idx] : undefined;
    }
    case "with-ref": {
      const test = resolve.test.filter((_, i) => onTrade[i]);
      const idx = fallbackIdx(
        test,
        test.findIndex((e) => e !== null && refName === e),
      );
      return idx !== -1 ? candidates[idx] : undefined;
    }
    case "trivial-merge": {
      const matching = matchStr.length
        ? candidates.filter((st) => statMatches(st, matchStr))
        : candidates;
      if (!matching.length) return undefined;
      return mergeTradeIds(matching);
    }
    default:
      // "percent-merge" / "flag-merge" are not emitted by current data (EE2 skips them too).
      return undefined;
  }
}

/** First stat with every member's trade ids appended (deduped); input stats are not modified. */
function mergeTradeIds(stats: Stat[]): Stat {
  const [first, ...rest] = stats;
  const ids: Record<string, string[]> = {};
  for (const [type, list] of Object.entries(first.trade.ids)) ids[type] = [...list];
  for (const st of rest) {
    for (const [type, list] of Object.entries(st.trade.ids)) {
      const tradeId = list[0];
      const dest = (ids[type] ??= []);
      if (!dest.includes(tradeId)) dest.push(tradeId);
    }
  }
  return { ...first, trade: { ...first.trade, ids } };
}

/** "WEAPON"/"ARMOUR" match the category families; anything else is a literal category. */
function categoryMatches(actual: ItemCategory | undefined, expected: string): boolean {
  if (actual == null) return false;
  switch (expected) {
    case "WEAPON":
      return WEAPON.has(actual);
    case "ARMOUR":
      return ARMOUR.has(actual);
    default:
      return expected === actual;
  }
}
