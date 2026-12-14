/**
 * Stat filters -> trade2 `query.stats` groups.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * trade/pathofexile-trade.ts `createTradeRequest` (stats part), `tradeIdToQuery`,
 * `getMinMax`. See NOTICE.
 *
 * Unticked (disabled) stats are omitted entirely. EE2 forwards them with
 * `disabled: true` so the website link keeps the toggles; the API call does
 * not need them.
 */
import { STAT_BY_REF, pseudoStatByRef } from "../assets/data";
import { ItemCategory } from "../parser/meta";
import { ModifierType } from "../parser/modifiers";
import type { ParsedItem } from "../parser/parsed-item";
import { INTERNAL_TRADE_IDS, ItemHasEmptyModifier, type StatFilter } from "./filter-interfaces";
import { finiteNumber as num, setIn } from "./query-object-utils";
import { applyPropertyFilter } from "./trade-query-property-filters";
import type { TradeQuery, TradeStatFilter, TradeStatGroup } from "./trade-query-types";

const EMPTY_MODIFIER_TEXT = [
  "# Empty Modifiers",
  "# Empty Prefix Modifiers",
  "# Empty Suffix Modifiers",
];

export function getMinMax(roll: StatFilter["roll"]) {
  if (!roll) return { min: undefined, max: undefined };
  const sign = roll.tradeInvert ? -1 : 1;
  const min = num(roll.min);
  const max = num(roll.max);
  const a = min === undefined ? undefined : min * sign;
  const b = max === undefined ? undefined : max * sign;
  return !roll.tradeInvert ? { min: a, max: b } : { min: b, max: a };
}

function tradeIdToQuery(id: string, stat: StatFilter): TradeStatFilter {
  const tradeId = stat.option != null ? `${id}|${stat.option.value}` : id;
  return { id: tradeId, value: { ...getMinMax(stat.roll) } };
}

/** Apply synthetic (`item.*`) filters that map to non-stat query parts. */
function applyInternalFilters(query: TradeQuery["query"], stats: StatFilter[], item: ParsedItem) {
  for (const stat of stats) {
    if (stat.disabled) continue;

    if (stat.tradeId[0] === "item.has_empty_modifier") {
      const text = EMPTY_MODIFIER_TEXT[stat.option!.value as ItemHasEmptyModifier];
      const id = pseudoStatByRef(text)?.trade.ids[ModifierType.Pseudo]?.[0];
      if (id) {
        query.stats.push({
          type: "count",
          value: { min: 1, max: 1 },
          filters: [{ id, value: { ...getMinMax(stat.roll) } }],
        });
      }
    } else if (stat.tradeId[0] === "item.rarity_magic") {
      setIn(query.filters, "type_filters.filters.rarity.option", "magic");
    } else if (stat.tradeId[0].startsWith("item.")) {
      applyPropertyFilter(query, stat);
    } else if (
      // https://github.com/SnosMe/awakened-poe-trade/issues/758
      item.category === ItemCategory.Flask &&
      stat.statRef === "#% increased Charge Recovery" &&
      !stats.some((s) => s.statRef === "#% increased effect")
    ) {
      const id = STAT_BY_REF("#% increased effect")?.trade.ids[ModifierType.Explicit]?.[0];
      if (id) query.stats.push({ type: "not", filters: [{ id }] });
    }
  }
}

export function applyStatFilters(
  query: TradeQuery["query"],
  allStats: StatFilter[],
  item: ParsedItem,
) {
  applyInternalFilters(query, allStats, item);

  const qAnd: TradeStatGroup = query.stats[0];
  const stats = allStats.filter(
    (stat) => !stat.disabled && !INTERNAL_TRADE_IDS.includes(stat.tradeId[0]),
  );
  for (const stat of stats) {
    if (!stat.tradeId?.length) continue;
    if (stat.tradeId.length === 1) {
      qAnd.filters.push(tradeIdToQuery(stat.tradeId[0], stat));
    } else {
      query.stats.push({
        type: "count",
        value: { min: 1 },
        filters: stat.tradeId.map((id) => tradeIdToQuery(id, stat)),
      });
    }
  }
}
