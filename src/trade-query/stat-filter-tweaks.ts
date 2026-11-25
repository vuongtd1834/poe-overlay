/**
 * Post-processing rules applied to the "similar item" stat filter list.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-stat-filters.ts (`finalFilterTweaks` and helpers). See NOTICE.
 */
import { ItemCategory } from "../parser/meta";
import { ModifierType } from "../parser/modifiers";
import { ItemRarity, itemIsModifiable } from "../parser/parsed-item";
import { createEmptyModifierFilter } from "./empty-modifier-filter";
import { maxUsefulItemLevel } from "./filter-common";
import { FilterTag, type FiltersCreationContext, type StatFilter } from "./filter-interfaces";

export function enableAllFilters(filters: StatFilter[]) {
  for (const filter of filters) {
    if (!filter.hidden) filter.disabled = false;
  }
}

function applyFlaskRules(filters: StatFilter[]) {
  const usedEnkindling = filters.find(
    (filter) => filter.statRef === "Gains no Charges during Flask Effect",
  );
  for (const filter of filters) {
    if (filter.tag === FilterTag.Enchant && !usedEnkindling) {
      filter.hidden = "hide_harvest_and_instilling";
      filter.disabled = true;
    }
  }
}

function hideAllAugments(filters: StatFilter[]) {
  for (const filter of filters) {
    if (filter.tag === FilterTag.Augment || filter.tag === FilterTag.AddedAugment) {
      filter.disabled = true;
      if (filter.statRef === "Destroys all Augment Sockets on the item to create a Jewel Socket") {
        continue;
      }
      filter.hidden = "filters.hide_const_roll";
    }
  }
}

/**
 * Default pre-ticks for the "similar item" preset. EE2 relies on pseudo stats
 * (not ported) to give the search a starting point; without them nothing would
 * be ticked and a rare search would match every item of the type. Local rule:
 * magic items tick every explicit; rares tick only top-tier (T1/T2) explicits
 * (same tier cut-off EE2 uses for its exact preset).
 */
export function applyDefaultTicks(ctx: FiltersCreationContext) {
  const { item } = ctx;
  if (item.rarity !== ItemRarity.Magic && item.rarity !== ItemRarity.Rare) return;
  for (const filter of ctx.filters) {
    if (filter.hidden || filter.tag !== FilterTag.Explicit) continue;
    if (item.rarity === ItemRarity.Magic) {
      filter.disabled = false;
    } else if (
      filter.sources.some((s) => s.modifier.info.tier != null && s.modifier.info.tier <= 2)
    ) {
      filter.disabled = false;
    }
  }
}

export function applyExactItemRules(ctx: FiltersCreationContext) {
  const { item } = ctx;
  if (item.category === ItemCategory.Flask) applyFlaskRules(ctx.filters);
}

export function finalFilterTweaks(ctx: FiltersCreationContext) {
  const { item } = ctx;

  if (item.category === ItemCategory.Flask) applyFlaskRules(ctx.filters);

  if (
    item.rarity === ItemRarity.Unique &&
    item.info.refName !== "Morior Invictus" &&
    item.info.refName !== "Darkness Enthroned"
  ) {
    hideAllAugments(ctx.filters);
  }

  const empty = createEmptyModifierFilter(ctx, "similar");
  if (empty) ctx.filters.push(empty);

  for (const filter of ctx.filters) {
    if (
      filter.tag === FilterTag.Fractured ||
      filter.tag === FilterTag.Desecrated ||
      filter.tag === FilterTag.Crafted
    ) {
      const mod = item.statsByType.find((m) => m.stat.ref === filter.statRef)!;
      if (mod.stat.trade.ids[ModifierType.Explicit]) {
        // hide only if the fractured/desecrated mod has a plain explicit variant
        filter.hidden = "filters.hide_for_crafting";
      }
    } else if (filter.tag === FilterTag.Skill && filter.roll) {
      filter.disabled = filter.roll.value < 19;
      if (filter.disabled) filter.hidden = "filters.hide_not_max_level";
    }
    if (item.category === ItemCategory.Map) {
      if (filter.tag !== FilterTag.Property && filter.tag !== FilterTag.Desecrated) {
        filter.disabled = true;
        filter.hidden = "filters.hide_for_map";
      }
    }
    if (item.category === ItemCategory.Tablet && filter.statRef === "# uses remaining") {
      filter.hidden = undefined;
    }
    const added = filter.sources.find((s) => s.stat.fromAddedAugment);
    if (added) filter.editorAdded = added.stat.fromAddedAugment;
  }

  if (
    item.rarity === ItemRarity.Magic &&
    itemIsModifiable(item) &&
    item.itemLevel &&
    maxUsefulItemLevel(item.category) - 3 > item.itemLevel
  ) {
    ctx.filters.push({
      tradeId: ["item.rarity_magic"],
      text: "Rarity: Magic",
      statRef: "Rarity: Magic",
      disabled: true,
      hidden: "filters.hide_low_ilvl",
      tag: FilterTag.Pseudo,
      sources: [],
    });
  }

  applyDefaultTicks(ctx);

  if (item.rarity === ItemRarity.Unique || item.category === ItemCategory.Relic) {
    const countVisible = ctx.filters.reduce((cnt, f) => (f.hidden ? cnt : cnt + 1), 0);
    if (countVisible <= 3) enableAllFilters(ctx.filters);
  }
}
