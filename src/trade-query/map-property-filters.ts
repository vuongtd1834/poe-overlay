/**
 * Waystone (map) property filters: revives, pack size, drop chance, item
 * rarity, monsters, gold. All unticked by default (EE2).
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/pseudo/item-property.ts `mapProps`. See NOTICE.
 */
import { calcPropBounds } from "../parser/calc-q20";
import type { ParsedItem } from "../parser/parsed-item";
import type { FiltersCreationContext } from "./filter-interfaces";
import { propToFilter } from "./item-property-to-filter";

interface MapPropRow {
  value: (item: ParsedItem) => number | undefined;
  ref: string;
  tradeId: string;
  hidden?: string;
}

// order matters: it is the display order
const MAP_PROP_ROWS: MapPropRow[] = [
  {
    value: (i) => i.mapRevives,
    ref: "Revives Available: #",
    tradeId: "item.map_revives",
    hidden: "filters.hide_revives",
  },
  { value: (i) => i.mapPackSize, ref: "Monster Pack Size: #", tradeId: "item.map_pack_size" },
  {
    value: (i) => i.mapMagicMonsters,
    ref: "Magic Monsters: #",
    tradeId: "item.map_magic_monsters",
  },
  { value: (i) => i.mapRareMonsters, ref: "Rare Monsters: #", tradeId: "item.map_rare_monsters" },
  {
    value: (i) => i.mapDropChance,
    ref: "Waystone Drop Chance: #%",
    tradeId: "item.map_drop_chance",
  },
  { value: (i) => i.mapItemRarity, ref: "Map Item Rarity: #%", tradeId: "item.map_item_rarity" },
  { value: (i) => i.mapGold, ref: "Gold Found: #%", tradeId: "item.map_gold" },
  // EE2: monster rarity / effectiveness reuse the rare / magic monsters trade ids
  {
    value: (i) => i.mapMonsterRarity,
    ref: "Monster Rarity: #%",
    tradeId: "item.map_rare_monsters",
  },
  {
    value: (i) => i.mapEffectiveness,
    ref: "Monster Effectiveness: #%",
    tradeId: "item.map_magic_monsters",
  },
];

export function mapProps(ctx: FiltersCreationContext): void {
  const { item } = ctx;
  for (const row of MAP_PROP_ROWS) {
    const total = row.value(item);
    if (!total) continue;
    const prop = calcPropBounds(total, { flat: [], incr: [] }, item);
    ctx.filters.push(
      propToFilter(
        {
          ref: row.ref,
          tradeId: row.tradeId,
          roll: prop.roll,
          sources: prop.sources,
          disabled: true,
          hidden: row.hidden,
        },
        ctx,
      ),
    );
  }
}
