/**
 * "Has empty prefix/suffix" synthetic filter for craftable rare/magic items.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-stat-filters.ts (`showHasEmptyModifier`, `itemMaxModifiersBySlot`).
 */
import { ItemCategory } from "../parser/meta";
import { ItemRarity, itemIsModifiable, type ParsedItem } from "../parser/parsed-item";
import { explicitModifierCount } from "./filter-common";
import {
  FilterTag,
  ItemHasEmptyModifier,
  type FiltersCreationContext,
  type StatFilter,
  type StatFilterRoll,
} from "./filter-interfaces";

function itemBaseMaxModifiersOfType(
  category: ItemCategory | undefined,
  rarity: ItemRarity | undefined,
) {
  if (rarity === ItemRarity.Normal) return 0;
  if (rarity === ItemRarity.Magic) return 1;
  switch (category) {
    case ItemCategory.Jewel:
    case ItemCategory.Tablet:
    case ItemCategory.Relic:
    case ItemCategory.SanctumRelic:
      return 2;
    default:
      return 3;
  }
}

export function itemMaxModifiersBySlot(
  item: ParsedItem,
  statsAndRolls: Array<{ statRef: string; roll?: StatFilterRoll }>,
) {
  const base = itemBaseMaxModifiersOfType(item.category, item.rarity);
  const maxAmount = [2 * base, base, base];
  for (const { statRef, roll } of statsAndRolls) {
    if (statRef === "# Prefix Modifier allowed") {
      maxAmount[ItemHasEmptyModifier.Prefix] += roll?.value ?? 0;
    } else if (statRef === "# Suffix Modifier allowed") {
      maxAmount[ItemHasEmptyModifier.Suffix] += roll?.value ?? 0;
    }
  }
  maxAmount[ItemHasEmptyModifier.Prefix] = Math.max(0, maxAmount[ItemHasEmptyModifier.Prefix]);
  maxAmount[ItemHasEmptyModifier.Suffix] = Math.max(0, maxAmount[ItemHasEmptyModifier.Suffix]);
  maxAmount[ItemHasEmptyModifier.Any] =
    maxAmount[ItemHasEmptyModifier.Prefix] + maxAmount[ItemHasEmptyModifier.Suffix];
  return maxAmount;
}

function showHasEmptyModifier(ctx: FiltersCreationContext) {
  const { item } = ctx;
  if (!itemIsModifiable(item) || item.category === ItemCategory.Map) return false;
  if (item.rarity !== ItemRarity.Rare && item.rarity !== ItemRarity.Magic) return false;

  const { prefixes, suffixes, total } = explicitModifierCount(item);
  const maxAmount = itemMaxModifiersBySlot(item, ctx.filters);
  if (total === maxAmount[ItemHasEmptyModifier.Any] || total === 0) return false;

  const empty =
    suffixes === maxAmount[ItemHasEmptyModifier.Suffix]
      ? ItemHasEmptyModifier.Prefix
      : prefixes === maxAmount[ItemHasEmptyModifier.Prefix]
        ? ItemHasEmptyModifier.Suffix
        : ItemHasEmptyModifier.Any;
  const counts = {
    [ItemHasEmptyModifier.Any]: maxAmount[ItemHasEmptyModifier.Any] - total,
    [ItemHasEmptyModifier.Prefix]: maxAmount[ItemHasEmptyModifier.Prefix] - prefixes,
    [ItemHasEmptyModifier.Suffix]: maxAmount[ItemHasEmptyModifier.Suffix] - suffixes,
  };
  return { empty, counts };
}

/** Build the synthetic filter (or undefined if the item has no free slot). */
export function createEmptyModifierFilter(
  ctx: FiltersCreationContext,
  mode: "exact" | "similar",
): StatFilter | undefined {
  const info = showHasEmptyModifier(ctx);
  if (info === false) return undefined;
  const roll = info.counts[info.empty];
  return {
    tradeId: ["item.has_empty_modifier"],
    text: "# Empty Modifier",
    statRef: "# Empty Modifier",
    disabled: mode === "similar", // exact: on; similar: hidden + off
    ...(mode === "similar" ? { hidden: "filters.hide_empty_mod" } : {}),
    tag: FilterTag.Pseudo,
    sources: [],
    option: { value: info.empty },
    additionalInfo: { emptyModifierInfo: info.counts },
    roll: {
      value: roll,
      min: roll,
      max: undefined,
      default: { min: roll, max: roll },
      dp: false,
      isNegated: false,
    },
  };
}
