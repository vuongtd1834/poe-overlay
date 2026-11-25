/**
 * Optional live trade2 data (items + stats) used as a fallback by the parser.
 * Ported from Exiled Exchange 2 (MIT): renderer/src/assets/data/index.ts
 * `loadTradeData` and renderer/src/web/background/TradeData.ts. EE2 downloads
 * the data itself via Vue global state; here the data is injected by the
 * caller (the Rust/Tauri side owns networking) through `setTradeData`.
 * Empty until injected.
 */
import { GEM, ItemCategory } from "../../parser/meta";
import { ItemRarity } from "../../parser/parsed-item";
import type { BaseType } from "./game-data-interfaces";

/** Shape of `/api/trade2/data/items` response. */
export interface RawTradeItems {
  result: Array<{ entries: Array<{ type?: string; text?: string }> }>;
}
/** Shape of `/api/trade2/data/stats` response. */
export interface RawTradeStats {
  result: Array<{ id: string; entries: Array<{ id: string; text: string }> }>;
}

let tradeItemNames = new Set<string>();
let tradeStatIds = new Set<string>();
let tradeStatByText = new Map<string, { [type: string]: string[] }>();

/** Replace trade data from raw trade2 API payloads. */
export function setTradeData(raw: { items?: RawTradeItems; stats?: RawTradeStats }): void {
  if (raw.items) {
    const names = new Set<string>();
    for (const category of raw.items.result) {
      for (const { type, text } of category.entries) {
        if (type) names.add(type);
        if (text) names.add(text);
      }
    }
    tradeItemNames = names;
  }
  if (raw.stats) {
    const ids = new Set<string>();
    const byText = new Map<string, { [type: string]: string[] }>();
    for (const { id: modType, entries } of raw.stats.result) {
      for (const { id: statId, text } of entries) {
        let modMap = byText.get(text);
        if (!modMap) byText.set(text, (modMap = {}));
        (modMap[modType] ??= []).push(statId);
        ids.add(statId);
      }
    }
    tradeStatIds = ids;
    tradeStatByText = byText;
  }
}

export function clearTradeData(): void {
  tradeItemNames = new Set();
  tradeStatIds = new Set();
  tradeStatByText = new Map();
}

export function TRADE_STAT_BY_STAT_ID(tradeId: string): boolean {
  return tradeStatIds.has(tradeId);
}

export function TRADE_STAT_BY_MATCH_STR(name: string): { [type: string]: string[] } | undefined {
  return tradeStatByText.get(name);
}

const stubBase = (
  name: string,
  namespace: BaseType["namespace"],
  extra: Partial<BaseType>,
): BaseType => ({
  name,
  refName: name,
  namespace,
  icon: "%NOT_FOUND%",
  tags: [],
  ...extra,
});

/** Build a synthetic BaseType from trade item names (EE2 fallback lookup). */
export function TRADE_ITEM_BY_REF(
  itemQuery: {
    baseType?: string;
    name?: string;
    rarity?: ItemRarity;
    category?: ItemCategory;
  },
  forceCraftable?: boolean,
): BaseType[] | undefined {
  const items = tradeItemNames;
  const { baseType, name, rarity, category } = itemQuery;
  let base: BaseType | undefined;

  if (category && GEM.has(category)) {
    if (name && items.has(name)) base = stubBase(name, "GEM", { gem: {} });
  } else if (rarity === ItemRarity.Unique) {
    if (name && items.has(`${name} ${baseType}`)) {
      base = stubBase(name, "UNIQUE", { unique: { base: baseType! } });
    }
  } else if (!baseType) {
    if (name && items.has(name)) {
      const craftable = category
        ? { category }
        : forceCraftable
          ? { category: name as ItemCategory }
          : undefined;
      base = stubBase(name, "ITEM", { craftable });
    }
  } else if (items.has(baseType)) {
    base = stubBase(baseType, "ITEM", {
      craftable: { category: ItemCategory.Unknown },
    });
  }
  return base ? [base] : undefined;
}
