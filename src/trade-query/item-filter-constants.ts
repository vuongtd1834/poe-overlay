/** Categories where quality above 20 is worth filtering on (EE2). */
import { ARMOUR, ItemCategory, WEAPON } from "../parser/meta";

export const CATEGORIES_WITH_USEFUL_QUALITY = new Set([
  ItemCategory.Flask,
  ItemCategory.Charm,
  ItemCategory.Tincture,
  ...WEAPON,
  ...ARMOUR,
]);
