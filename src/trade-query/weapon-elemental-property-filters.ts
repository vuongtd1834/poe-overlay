/**
 * Weapon Total / Elemental DPS rows + per-element breakdown used to restrict
 * Elemental DPS to fire / cold / lightning. Ported from Exiled Exchange 2 (MIT,
 * (c) Alexander Drozdov) filters/pseudo/item-property.ts `weaponProps`. See NOTICE.
 */
import { calcPropBounds } from "../parser/calc-q20";
import type { StatRoll } from "../parser/modifiers";
import {
  ELEMENTAL_INFO_KEYS,
  ItemIsElementalModifier,
  type FiltersCreationContext,
  type StatFilterRoll,
} from "./filter-interfaces";
import { mulRoll, propToFilter } from "./item-property-to-filter";
import { shortRollToFilter } from "./stat-roll-window";

export const FIRE = "Adds # to # Fire Damage";
export const COLD = "Adds # to # Cold Damage";
export const LIGHTNING = "Adds # to # Lightning Damage";
export const flatDamage = (...refs: string[]) => ({ flat: refs, incr: [] as string[] });

export function pushElementalRows(
  ctx: FiltersCreationContext,
  v: {
    aps: StatRoll;
    edps: StatRoll;
    dps: StatRoll;
    eleSources: ReturnType<typeof calcPropBounds>["sources"];
    physSources: ReturnType<typeof calcPropBounds>["sources"];
  },
) {
  const { item } = ctx;
  // per-element DPS, used by the UI to restrict the row to a single element
  const elementalInfo: Record<string, StatFilterRoll> = {};
  const perElement: Array<[ItemIsElementalModifier, number | undefined, string]> = [
    [ItemIsElementalModifier.Fire, item.weaponFIRE, FIRE],
    [ItemIsElementalModifier.Cold, item.weaponCOLD, COLD],
    [ItemIsElementalModifier.Lightning, item.weaponLIGHTNING, LIGHTNING],
  ];
  for (const [element, total, ref] of perElement) {
    const dmg = calcPropBounds(total ?? 0, flatDamage(ref), item);
    const elementDps = mulRoll(dmg.roll, v.aps);
    if (elementDps.value !== 0) {
      elementalInfo[ELEMENTAL_INFO_KEYS[element]] = shortRollToFilter(
        elementDps,
        ctx.searchInRange,
        item,
      );
    }
  }

  ctx.filters.push(
    propToFilter(
      {
        ref: "Total DPS: #",
        tradeId: "item.total_dps",
        roll: v.dps,
        sources: [...v.eleSources, ...v.physSources],
        disabled: false,
      },
      ctx,
    ),
  );

  const eleShare = v.edps.value / v.dps.value;
  const elementalFilter = propToFilter(
    {
      ref: "Elemental DPS: #",
      tradeId: "item.elemental_dps",
      roll: v.edps,
      sources: v.eleSources,
      disabled: eleShare < 0.15,
      hidden: eleShare < 0.15 ? "filters.hide_ele_dps" : undefined,
      option: { value: ItemIsElementalModifier.Any },
    },
    ctx,
  );
  if (Object.keys(elementalInfo).length) {
    elementalInfo[ELEMENTAL_INFO_KEYS[ItemIsElementalModifier.Any]] = elementalFilter.roll!;
    elementalFilter.additionalInfo = { elementalInfo };
  }
  ctx.filters.push(elementalFilter);
}
