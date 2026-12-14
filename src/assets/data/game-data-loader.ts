/**
 * Game data loader (items/stats ndjson + client strings) as module state.
 * Ported from Exiled Exchange 2 (MIT) renderer/src/assets/data/index.ts.
 *
 * Differences from EE2: no Vue refs, English only, no prebuilt binary hash
 * indexes (Maps are built in memory at init; ~6.5k records) and the ndjson
 * source is injected (`fetchDataSource` in the app, fs in tests).
 */
import { CLIENT_STRINGS_EN } from "./client-strings-en";
import {
  augmentsToLookup,
  augmentsToLookupTradeId,
  buildCatalystTagMaps,
  buildCatalystTypes,
  emptyAugmentGroup,
  groupAugments,
} from "./game-data-augments";
import type {
  AugmentDataByAugment,
  AugmentDataByTradeId,
  AugmentGroup,
  BaseType,
  CatalystGroup,
  Stat,
  StatMatcher,
  TranslationDict,
} from "./game-data-interfaces";
import { isStatGroup, statMatches, statsOf, type StatOrGroup } from "./stat-group-interfaces";

export * from "./game-data-interfaces";
export * from "./stat-group-interfaces";
export * from "./trade-data-registry";

/** Where raw ndjson text comes from. */
export interface GameDataSource {
  loadText(file: "items.ndjson" | "stats.ndjson"): Promise<string>;
}

/** Browser/Tauri-webview source: files served from Vite `public/data/en/`. */
export const fetchDataSource: GameDataSource = {
  async loadText(file) {
    const res = await fetch(`${import.meta.env.BASE_URL}data/en/${file}`);
    if (!res.ok) throw new Error(`Failed to load ${file}: ${res.status}`);
    return res.text();
  },
};

export let CLIENT_STRINGS: TranslationDict = CLIENT_STRINGS_EN;
// EN-only build: the "reference" (untranslated) strings equal the client ones.
export let CLIENT_STRINGS_REF: TranslationDict = CLIENT_STRINGS_EN;
export let AUGMENT_DATA_BY_AUGMENT: AugmentDataByAugment = {};
export let AUGMENT_DATA_BY_TRADE_ID: AugmentDataByTradeId = {};
export let GROUPED_AUGMENTS: AugmentGroup<BaseType> = emptyAugmentGroup();
export let CATALYST_TYPES: CatalystGroup<BaseType[]> = {
  Normal: [],
  Refined: [],
};
export let CATALYST_TO_TAG: Record<string, string[]> = {};
export let TAG_TO_CATALYST: Record<string, string> = {};

type ItemKey = `${BaseType["namespace"]}::${string}`;
const itemsByName = new Map<ItemKey, BaseType[]>();
const itemsByRef = new Map<ItemKey, BaseType[]>();
// Keys point at the whole ndjson line (single stat or 1.0 stat group), first line wins.
const statsByRef = new Map<string, StatOrGroup>();
const statsByMatcher = new Map<string, StatOrGroup>();
let allItems: BaseType[] = [];
let allStats: Stat[] = [];
let initPromise: Promise<void> | undefined;

function parseNdjson<T>(text: string): T[] {
  const out: T[] = [];
  for (const line of text.split("\n")) {
    if (line) out.push(JSON.parse(line) as T);
  }
  return out;
}

function pushTo(map: Map<ItemKey, BaseType[]>, key: ItemKey, rec: BaseType) {
  const list = map.get(key);
  if (list) list.push(rec);
  else map.set(key, [rec]);
}

/** EE2 semantics: duplicates only matter for disc/unique variants. */
function lookup(map: Map<ItemKey, BaseType[]>, ns: string, name: string) {
  const list = map.get(`${ns}::${name}` as ItemKey);
  if (!list) return undefined;
  const out: BaseType[] = [];
  for (const rec of list) {
    out.push(rec);
    if (!rec.disc && !rec.unique) break;
  }
  return out;
}

export function ITEM_BY_TRANSLATED(ns: BaseType["namespace"], name: string) {
  return lookup(itemsByName, ns, name);
}
export function ITEM_BY_REF(ns: BaseType["namespace"], name: string) {
  return lookup(itemsByRef, ns, name);
}
/** Raw line (stat or group) owning matcher text `matchStr`; resolve groups with item context. */
export function STAT_BY_MATCH_STR_V2(matchStr: string): StatOrGroup | undefined {
  return statsByMatcher.get(matchStr);
}
/** Context-free lookup: a group only answers when exactly one member has the matcher. */
export function STAT_BY_MATCH_STR(
  matchStr: string,
): { matcher: StatMatcher; stat: Stat } | undefined {
  const line = statsByMatcher.get(matchStr);
  if (!line) return undefined;
  const stats = statsOf(line).filter((st) => statMatches(st, matchStr));
  if (stats.length !== 1) return undefined;
  const matcher = stats[0].matchers.find((m) => m.string === matchStr || m.advanced === matchStr)!;
  return { matcher, stat: stats[0] };
}
/** Raw line (stat or group) for a stat ref. */
export function STAT_BY_REF_V2(ref: string): StatOrGroup | undefined {
  return statsByRef.get(ref);
}
/** First stat with exactly this ref (group members included). */
export function STAT_BY_REF(ref: string): Stat | undefined {
  const line = statsByRef.get(ref);
  return line && statsOf(line).find((st) => st.ref === ref);
}
/** Stat with this ref that has a pseudo trade id (groups may mix pseudo and explicit). */
export function pseudoStatByRef(ref: string): Stat | undefined {
  const line = statsByRef.get(ref);
  if (line && isStatGroup(line)) {
    return line.stats.find((st) => st.ref === ref && "pseudo" in st.trade.ids);
  }
  return line;
}
/** All stats whose raw ndjson text could contain `includes` (EE2 helper). */
export function* STATS_ITERATOR(includes: string, andIncludes: string[] = []): Generator<Stat> {
  for (const s of allStats) {
    const json = JSON.stringify(s);
    if (json.includes(includes) && andIncludes.every((x) => json.includes(x))) {
      yield s;
    }
  }
}
export function ALL_ITEMS(): readonly BaseType[] {
  return allItems;
}

/** Assertion hook kept from EE2: declares a stat ref the parser relies on. */
export function stat(text: string) {
  return text;
}

function buildIndexes(items: BaseType[], stats: StatOrGroup[]) {
  itemsByName.clear();
  itemsByRef.clear();
  statsByRef.clear();
  statsByMatcher.clear();
  for (const rec of items) {
    pushTo(itemsByName, `${rec.namespace}::${rec.name}`, rec);
    pushTo(itemsByRef, `${rec.namespace}::${rec.refName}`, rec);
  }
  const setFirst = (map: Map<string, StatOrGroup>, key: string, line: StatOrGroup) => {
    if (!map.has(key)) map.set(key, line);
  };
  for (const line of stats) {
    for (const s of statsOf(line)) {
      setFirst(statsByRef, s.ref, line);
      for (const matcher of s.matchers) {
        setFirst(statsByMatcher, matcher.string, line);
        if (matcher.advanced) setFirst(statsByMatcher, matcher.advanced, line);
      }
    }
  }
}

function buildDerived(items: BaseType[]) {
  const augmentList = items
    .filter((r) => (r.craftable?.category as string | undefined) === "SoulCore")
    .filter((r) => r.augment?.some((s) => s.tradeId))
    .map((r) => ({ ...r, augment: r.augment!.filter((s) => s.tradeId) }));
  AUGMENT_DATA_BY_AUGMENT = augmentsToLookup(augmentList);
  AUGMENT_DATA_BY_TRADE_ID = augmentsToLookupTradeId(augmentList);
  GROUPED_AUGMENTS = groupAugments(augmentList);
  CATALYST_TYPES = buildCatalystTypes(items);
  const maps = buildCatalystTagMaps(CLIENT_STRINGS);
  CATALYST_TO_TAG = maps.toTag;
  TAG_TO_CATALYST = maps.toCatalyst;
}

/** Load + index game data. Idempotent; concurrent callers share one load. */
export function initGameData(source: GameDataSource = fetchDataSource): Promise<void> {
  initPromise ??= (async () => {
    const [itemsText, statsText] = await Promise.all([
      source.loadText("items.ndjson"),
      source.loadText("stats.ndjson"),
    ]);
    allItems = parseNdjson<BaseType>(itemsText);
    const statLines = parseNdjson<StatOrGroup>(statsText);
    allStats = statLines.flatMap(statsOf);
    buildIndexes(allItems, statLines);
    CLIENT_STRINGS = CLIENT_STRINGS_EN;
    CLIENT_STRINGS_REF = CLIENT_STRINGS_EN;
    buildDerived(allItems);
  })().catch((e) => {
    initPromise = undefined; // allow retry
    throw e;
  });
  return initPromise;
}
