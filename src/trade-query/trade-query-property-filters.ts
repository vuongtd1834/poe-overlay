/**
 * Item-property stat filters (`item.armour`, `item.total_dps`, `item.map_*`...)
 * -> trade2 `equipment_filters` / `map_filters`. Ported from Exiled Exchange 2
 * (MIT, (c) Alexander Drozdov) trade/pathofexile-trade.ts `createTradeRequest`
 * (internal trade id switch). See NOTICE.
 */
import { STAT_BY_REF } from "../assets/data";
import { ItemIsElementalModifier, type StatFilter } from "./filter-interfaces";
import { finiteNumber as num, setIn } from "./query-object-utils";
import type { TradeQuery } from "./trade-query-types";

/** item.* id -> [filter group, trade field, send max too]. Waystone filters are min-only (EE2 FIXME). */
const PROPERTY_TARGETS: Record<string, readonly [string, string, boolean]> = {
  "item.armour": ["equipment_filters", "ar", true],
  "item.evasion_rating": ["equipment_filters", "ev", true],
  "item.energy_shield": ["equipment_filters", "es", true],
  "item.runic_ward": ["equipment_filters", "ward", true],
  "item.block": ["equipment_filters", "block", true],
  "item.total_dps": ["equipment_filters", "dps", true],
  "item.physical_dps": ["equipment_filters", "pdps", true],
  "item.elemental_dps": ["equipment_filters", "edps", true],
  "item.crit": ["equipment_filters", "crit", true],
  "item.aps": ["equipment_filters", "aps", true],
  "item.spirit": ["equipment_filters", "spirit", true],
  "item.reload_time": ["equipment_filters", "reload_time", true],
  "item.map_revives": ["map_filters", "map_revives", false],
  "item.map_pack_size": ["map_filters", "map_packsize", false],
  "item.map_magic_monsters": ["map_filters", "map_magic_monsters", false],
  "item.map_rare_monsters": ["map_filters", "map_rare_monsters", false],
  "item.map_drop_chance": ["map_filters", "map_bonus", false],
  "item.map_item_rarity": ["map_filters", "map_iir", false],
  "item.map_gold": ["map_filters", "map_gold", false],
};

/** Fire/cold/lightning flat-damage mods, as `not` ids (all mod types). */
function elementalNotGroup(selected: ItemIsElementalModifier) {
  const idsOf = (ref: string) =>
    Object.values(STAT_BY_REF(ref)?.trade.ids ?? {})
      .flat()
      .map((id) => ({ id }));
  const fire = idsOf("Adds # to # Fire Damage");
  const cold = idsOf("Adds # to # Cold Damage");
  const lightning = idsOf("Adds # to # Lightning Damage");
  switch (selected) {
    case ItemIsElementalModifier.Fire:
      return [...cold, ...lightning];
    case ItemIsElementalModifier.Cold:
      return [...fire, ...lightning];
    case ItemIsElementalModifier.Lightning:
      return [...fire, ...cold];
    default:
      return [];
  }
}

/** Apply one enabled item-property filter; no-op for other synthetic ids. */
export function applyPropertyFilter(query: TradeQuery["query"], stat: StatFilter): void {
  const target = PROPERTY_TARGETS[stat.tradeId[0]];
  if (!target || !stat.roll) return;
  const [group, field, withMax] = target;
  setIn(query.filters, `${group}.filters.${field}.min`, num(stat.roll.min));
  if (withMax) setIn(query.filters, `${group}.filters.${field}.max`, num(stat.roll.max));

  if (stat.tradeId[0] === "item.elemental_dps" && stat.option) {
    const notGroup = elementalNotGroup(stat.option.value as ItemIsElementalModifier);
    if (notGroup.length) query.stats.push({ type: "not", filters: notGroup });
  }
}
