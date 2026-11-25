/**
 * Stat (modifier) filters with EE2 default pre-ticks.
 *  - `initUiModFilters`: "similar item" list (rolls windowed by `searchStatRange` %).
 *  - `createExactStatFilters`: "exact" list for bases / unidentified / finished items.
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * filters/create-stat-filters.ts. See NOTICE.
 *
 * Dropped PoE1-only paths: Atzoatl/Mirrored Tablet rules, cluster jewels,
 * heist/sentinel, anointments, Emperor's Vigilance base percentile.
 */
import { ItemCategory } from "../parser/meta";
import { ModifierType, type StatCalculated } from "../parser/modifiers";
import { ItemRarity, itemIsModifiable, type ParsedItem } from "../parser/parsed-item";
import { getMaxSockets } from "../parser/parser-augment-sockets";
import { createEmptyModifierFilter } from "./empty-modifier-filter";
import { explicitModifierCount } from "./filter-common";
import { FilterTag, type FiltersCreationContext, type StatFilter } from "./filter-interfaces";
import { filterItemProp } from "./item-property-filters";
import { applyPseudoFilters } from "./pseudo-filters-stub";
import { calculatedStatToFilter } from "./stat-filter-from-calculated";
import { applyExactItemRules, enableAllFilters, finalFilterTweaks } from "./stat-filter-tweaks";

export { calculatedStatToFilter };

export interface StatFilterOptions {
  /** +/- percent window around a roll (EE2 default 10) */
  searchStatRange: number;
  /** tick every visible filter (EE2 default false) */
  defaultAllSelected: boolean;
}

export function createExactStatFilters(
  item: ParsedItem,
  statsByType: StatCalculated[],
  opts: StatFilterOptions,
): StatFilter[] {
  const searchInRange = Math.min(2, opts.searchStatRange);

  if (item.mapBlighted) return [];
  if (item.isUnidentified && item.rarity === ItemRarity.Unique && !item.isSynthesised) {
    // want implicit here
    return statsByType
      .filter((mod) => mod.type === ModifierType.Implicit)
      .map((mod) => ({ ...calculatedStatToFilter(mod, searchInRange, item), disabled: false }));
  }

  const keepByType = [
    ModifierType.Pseudo,
    ModifierType.Fractured,
    ModifierType.Desecrated,
    ModifierType.Crafted,
    ModifierType.Enchant,
    ModifierType.Necropolis,
    ModifierType.Sanctum,
    ModifierType.Skill,
  ];
  if (!item.influences.length && !item.isFractured && item.category !== ItemCategory.Tincture) {
    keepByType.push(ModifierType.Implicit);
  }
  if (
    (item.rarity === ItemRarity.Magic ||
      (item.rarity === ItemRarity.Rare && explicitModifierCount(item).total < 5)) &&
    item.category !== ItemCategory.Map
  ) {
    keepByType.push(ModifierType.Explicit);
  }
  if (item.category === ItemCategory.Flask) keepByType.push(ModifierType.Crafted);

  const ctx: FiltersCreationContext = {
    item,
    searchInRange,
    filters: [],
    statsByType: statsByType.filter((calc) => keepByType.includes(calc.type)),
  };

  if (item.category === ItemCategory.Tablet) applyPseudoFilters(ctx); // "uses remaining"
  ctx.filters.push(
    ...ctx.statsByType.map((mod) => calculatedStatToFilter(mod, ctx.searchInRange, item)),
  );

  for (const filter of ctx.filters) {
    filter.hidden = undefined; // show all mods for exact
    if (
      // only the fractured explicit should be selected
      (item.isFractured && filter.tag === FilterTag.Explicit) ||
      (item.category === ItemCategory.Tablet && filter.tag === FilterTag.Implicit)
    ) {
      continue;
    }
    if (item.category === ItemCategory.Tablet) {
      filter.disabled = false;
    } else if (filter.tag === FilterTag.Explicit) {
      // only top tiers (T1/T2) are pre-ticked
      filter.disabled = !filter.sources.some(
        (source) => source.modifier.info.tier != null && source.modifier.info.tier <= 2,
      );
    } else if (filter.tag !== FilterTag.Property) {
      filter.disabled = false;
    }
    if (filter.statRef === "# uses remaining") {
      filter.roll!.min = filter.roll!.value;
      filter.roll!.default.min = filter.roll!.value;
      filter.roll!.default.max = filter.roll!.value;
    }
  }

  // fractured item but no mod actually marked fractured: treat explicits as fractured
  if (item.isFractured && !ctx.filters.some((f) => f.tag === FilterTag.Fractured)) {
    const asFractured = statsByType
      .filter((calc) => calc.type === ModifierType.Explicit)
      .map((mod) => calculatedStatToFilter(mod, ctx.searchInRange, item))
      .filter((f) => f.tag === FilterTag.Explicit)
      .map((f) => ({ ...f, tag: FilterTag.Fractured }));
    ctx.filters.push(...asFractured);
  }

  const empty = createEmptyModifierFilter(ctx, "exact");
  if (empty) ctx.filters.push(empty);

  applyExactItemRules(ctx);
  if (
    item.category === ItemCategory.SanctumRelic ||
    item.category === ItemCategory.Charm ||
    item.category === ItemCategory.Relic
  ) {
    enableAllFilters(ctx.filters);
  }
  if (opts.defaultAllSelected) enableAllFilters(ctx.filters);
  return ctx.filters;
}

export function initUiModFilters(item: ParsedItem, opts: StatFilterOptions): StatFilter[] {
  const ctx: FiltersCreationContext = {
    item,
    filters: [],
    searchInRange: item.rarity === ItemRarity.Normal ? 100 : opts.searchStatRange,
    statsByType: item.statsByType.map((calc) =>
      (calc.type === ModifierType.Fractured ||
        calc.type === ModifierType.Desecrated ||
        calc.type === ModifierType.Crafted) &&
      calc.stat.trade.ids[ModifierType.Explicit]
        ? { ...calc, type: ModifierType.Explicit }
        : calc,
    ),
  };

  if (item.info.refName !== "Split Personality") {
    filterItemProp(ctx);
    // TODO: see if there are other options here, don't want to include trade
    // site uniques with random augments
    if (item.rarity !== ItemRarity.Unique || !getMaxSockets(item)) {
      applyPseudoFilters(ctx);
    }
  }

  if (itemIsModifiable(item)) {
    const special = (t: ModifierType) =>
      t === ModifierType.Fractured || t === ModifierType.Desecrated || t === ModifierType.Crafted;
    ctx.statsByType = ctx.statsByType.filter((mod) => !special(mod.type));
    // sources are merged by stat, so keep only the sources of the special type itself
    const withFilteredSources = item.statsByType
      .filter((mod) => special(mod.type))
      .map((mod) => ({
        ...mod,
        sources: mod.sources.filter((source) => source.modifier.info.type === mod.type),
      }));
    ctx.statsByType.push(...withFilteredSources);
  }

  ctx.filters.push(
    ...ctx.statsByType.map((mod) => calculatedStatToFilter(mod, ctx.searchInRange, item)),
  );

  finalFilterTweaks(ctx);
  if (opts.defaultAllSelected) enableAllFilters(ctx.filters);
  return ctx.filters;
}
