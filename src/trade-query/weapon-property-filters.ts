/**
 * Weapon property filters: total / physical / elemental DPS (physical at 20%
 * quality), attacks per second, crit chance, reload time, spirit.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/pseudo/item-property.ts `weaponProps`. See NOTICE.
 */
import { stat } from "../assets/data";
import { calcPropBounds, propAt20Quality, QUALITY_STATS } from "../parser/calc-q20";
import { ItemCategory } from "../parser/meta";
import type { ParsedItem } from "../parser/parsed-item";
import type { FiltersCreationContext } from "./filter-interfaces";
import { addRoll, mulRoll, propToFilter } from "./item-property-to-filter";
import {
  FIRE,
  COLD,
  LIGHTNING,
  flatDamage,
  pushElementalRows,
} from "./weapon-elemental-property-filters";

/** Stats folded into the weapon property rows (removed from the mod list). */
export const WEAPON_STATS = new Set<string>([
  ...QUALITY_STATS.PHYSICAL_DAMAGE.flat,
  ...QUALITY_STATS.PHYSICAL_DAMAGE.incr,
  stat("#% increased Attack Speed"),
  stat("#% to Critical Hit Chance"),
  stat("Adds # to # Lightning Damage"),
  stat("Adds # to # Cold Damage"),
  stat("Adds # to # Fire Damage"),
  stat("#% increased Spirit"),
]);

const PDPS_CATEGORIES = new Set<ItemCategory | undefined>([
  ItemCategory.OneHandedAxe,
  ItemCategory.TwoHandedAxe,
  ItemCategory.OneHandedSword,
  ItemCategory.TwoHandedSword,
  ItemCategory.OneHandedMace,
  ItemCategory.TwoHandedMace,
  ItemCategory.Bow,
  ItemCategory.Warstaff,
  ItemCategory.Crossbow,
  ItemCategory.Spear,
  ItemCategory.Flail,
  ItemCategory.Trap,
]);

/** @returns true when at least one weapon property row was emitted */
export function weaponProps(ctx: FiltersCreationContext): boolean {
  const { item } = ctx;

  const aps = calcPropBounds(
    item.weaponAS ?? 0,
    { incr: ["#% increased Attack Speed"], flat: [] },
    item,
  );
  const physQ20 = propAt20Quality(item.weaponPHYSICAL ?? 0, QUALITY_STATS.PHYSICAL_DAMAGE, item);
  const pdps = mulRoll(physQ20.roll, aps.roll);
  const eleDmg = calcPropBounds(item.weaponELEMENTAL ?? 0, flatDamage(LIGHTNING, COLD, FIRE), item);
  const edps = mulRoll(eleDmg.roll, aps.roll);
  const dps = addRoll(pdps, edps);

  if (item.weaponELEMENTAL)
    pushElementalRows(ctx, {
      aps: aps.roll,
      edps,
      dps,
      eleSources: eleDmg.sources,
      physSources: physQ20.sources,
    });

  if (item.weaponPHYSICAL) {
    const physShare = pdps.value / dps.value;
    ctx.filters.push(
      propToFilter(
        {
          ref: "Physical DPS: #",
          tradeId: "item.physical_dps",
          roll: pdps,
          sources: physQ20.sources,
          disabled: !PDPS_CATEGORIES.has(item.category) || physShare < 0.67,
          hidden: physShare < 0.67 ? "filters.hide_phys_dps" : undefined,
        },
        ctx,
      ),
    );
  }

  if (item.weaponAS) {
    ctx.filters.push(
      propToFilter(
        {
          ref: "Attacks per Second: #",
          tradeId: "item.aps",
          roll: aps.roll,
          sources: aps.sources,
          dp: true,
          disabled: true,
        },
        ctx,
      ),
    );
  }
  pushMiscRows(ctx, item);

  return !!(
    item.weaponAS ||
    item.weaponCRIT ||
    item.weaponELEMENTAL ||
    item.weaponPHYSICAL ||
    item.weaponSPIRIT
  );
}

function pushMiscRows(ctx: FiltersCreationContext, item: ParsedItem) {
  if (item.weaponCRIT) {
    const crit = calcPropBounds(
      item.weaponCRIT,
      { incr: ["#% increased Critical Hit Chance"], flat: ["#% to Critical Hit Chance"] },
      item,
    );
    ctx.filters.push(
      propToFilter(
        {
          ref: "Critical Hit Chance: #%",
          tradeId: "item.crit",
          roll: crit.roll,
          sources: crit.sources,
          dp: true,
          disabled: true,
        },
        ctx,
      ),
    );
  }
  if (item.weaponRELOAD) {
    // inverted: lower reload time is better
    const reload = calcPropBounds(
      item.weaponRELOAD,
      { incr: ["#% increased Attack Speed"], flat: [] },
      item,
      true,
    );
    ctx.filters.push(
      propToFilter(
        {
          ref: "Reload Time: #",
          tradeId: "item.reload_time",
          roll: reload.roll,
          sources: reload.sources,
          dp: true,
          disabled: true,
        },
        ctx,
      ),
    );
  }
  if (item.weaponSPIRIT) {
    const spirit = calcPropBounds(
      item.weaponSPIRIT,
      { flat: [], incr: ["#% increased Spirit"] },
      item,
    );
    ctx.filters.push(
      propToFilter(
        {
          ref: "Spirit: #%",
          tradeId: "item.spirit",
          roll: spirit.roll,
          sources: spirit.sources,
          disabled: false,
        },
        ctx,
      ),
    );
  }
}
