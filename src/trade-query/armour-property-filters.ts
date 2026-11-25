/**
 * Armour / Evasion / Energy Shield / Block / Runic Ward property filters.
 * Values are recomputed at 20% quality (AR/EV/ES) like EE2.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/pseudo/item-property.ts `armourProps`. See NOTICE.
 */
import { stat } from "../assets/data";
import { calcPropBounds, propAt20Quality, QUALITY_STATS } from "../parser/calc-q20";
import type { FiltersCreationContext } from "./filter-interfaces";
import { propToFilter } from "./item-property-to-filter";

/** Stats folded into the armour property rows (removed from the mod list). */
export const ARMOUR_STATS = new Set<string>([
  ...QUALITY_STATS.ARMOUR.flat,
  ...QUALITY_STATS.EVASION.flat,
  ...QUALITY_STATS.ENERGY_SHIELD.flat,
  ...QUALITY_STATS.WARD.flat,
  ...QUALITY_STATS.ARMOUR.incr,
  ...QUALITY_STATS.EVASION.incr,
  ...QUALITY_STATS.ENERGY_SHIELD.incr,
  ...QUALITY_STATS.WARD.incr,
  stat("#% increased Block chance"),
]);

/** @returns true when at least one armour property row was emitted */
export function armourProps(ctx: FiltersCreationContext): boolean {
  const { item } = ctx;

  // EE2 pre-ticks all of AR/EV/ES (its single-attribute check is always true in PoE2)
  const q20Rows = [
    { total: item.armourAR, group: QUALITY_STATS.ARMOUR, ref: "Armour: #", id: "item.armour" },
    {
      total: item.armourEV,
      group: QUALITY_STATS.EVASION,
      ref: "Evasion Rating: #",
      id: "item.evasion_rating",
    },
    {
      total: item.armourES,
      group: QUALITY_STATS.ENERGY_SHIELD,
      ref: "Energy Shield: #",
      id: "item.energy_shield",
    },
  ];
  for (const row of q20Rows) {
    if (!row.total) continue;
    const q20 = propAt20Quality(row.total, row.group, item);
    ctx.filters.push(
      propToFilter(
        { ref: row.ref, tradeId: row.id, roll: q20.roll, sources: q20.sources, disabled: false },
        ctx,
      ),
    );
  }

  if (item.armourBLOCK) {
    const block = calcPropBounds(
      item.armourBLOCK,
      { flat: [], incr: ["#% increased Block chance"] },
      item,
    );
    ctx.filters.push(
      propToFilter(
        {
          ref: "Block: #%",
          tradeId: "item.block",
          roll: block.roll,
          sources: block.sources,
          disabled: true,
        },
        ctx,
      ),
    );
  }

  if (item.armourRW) {
    const ward = calcPropBounds(item.armourRW, QUALITY_STATS.WARD, item);
    ctx.filters.push(
      propToFilter(
        {
          ref: "Runic Ward: #",
          tradeId: "item.runic_ward",
          roll: ward.roll,
          sources: ward.sources,
          disabled: true,
        },
        ctx,
      ),
    );
  }

  return !!(item.armourAR || item.armourEV || item.armourES || item.armourRW || item.armourBLOCK);
}
