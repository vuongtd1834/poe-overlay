/**
 * Stat group format introduced with the PoE2 1.0 data (EE2 "resolve v2").
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 *
 * A stats.ndjson line is either a single `Stat` or a `StatGroup`: several stats that share
 * matcher text (e.g. local vs global "#% increased Armour") plus a rule that picks the right one
 * from the item context (see `src/parser/stat-group-resolver.ts`).
 */
import type { Stat } from "./game-data-interfaces";

export interface StatGroup {
  resolve: StatGroupResolver;
  stats: Stat[];
}

export type StatOrGroup = Stat | StatGroup;

export type StatGroupResolver =
  | { strat: "select"; test: Array<string | null> }
  | { strat: "filter"; test: Array<string | null> }
  | { strat: "with-ref"; test: Array<string | null> }
  | { strat: "only-type"; test: Array<{ [type: string]: string } | null> }
  | { strat: "trivial-merge" }
  | { strat: "percent-merge"; kind: Array<"percent" | "value"> }
  | { strat: "flag-merge"; kind: Array<"flag" | "value"> };

export function isStatGroup(s: StatOrGroup): s is StatGroup {
  return "stats" in s;
}

/** Stats of a line: the group's members, or the single stat itself. */
export function statsOf(s: StatOrGroup): Stat[] {
  return isStatGroup(s) ? s.stats : [s];
}

/** True when one of the stat's matchers is exactly `matchStr` (plain or advanced form). */
export function statMatches(stat: Stat, matchStr: string): boolean {
  return stat.matchers.some((m) => m.string === matchStr || m.advanced === matchStr);
}
