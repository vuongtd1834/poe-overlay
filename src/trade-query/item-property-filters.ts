/**
 * Item-property filters entry point (armour / weapon / waystone rows). Ported from Exiled Exchange 2 (MIT, (c) Alexander
 * Drozdov) filters/pseudo/item-property.ts `filterItemProp`. See NOTICE.
 *
 * Mods already folded into a property row (e.g. flat AR, % increased physical
 * damage) are removed from `ctx.statsByType` to avoid double filtering.
 */
import { ARMOUR, ItemCategory, WEAPON } from "../parser/meta";
import type { FiltersCreationContext } from "./filter-interfaces";
import { ARMOUR_STATS, armourProps } from "./armour-property-filters";
import { mapProps } from "./map-property-filters";
import { WEAPON_STATS, weaponProps } from "./weapon-property-filters";

function removeUsedStats(ctx: FiltersCreationContext, stats: Set<string>) {
  ctx.statsByType = ctx.statsByType.filter((m) => !stats.has(m.stat.ref));
}

export function filterItemProp(ctx: FiltersCreationContext): void {
  const category = ctx.item.category;
  if (category && ARMOUR.has(category) && armourProps(ctx)) removeUsedStats(ctx, ARMOUR_STATS);
  if (category && WEAPON.has(category) && weaponProps(ctx)) removeUsedStats(ctx, WEAPON_STATS);
  if (category === ItemCategory.Map) mapProps(ctx);
}
