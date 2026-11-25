/**
 * Filter state model (item-level filters + per-stat filters + presets).
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov)
 * renderer/src/web/price-check/filters/interfaces.ts. See NOTICE.
 *
 * Plain serializable objects (no Vue reactivity): the React UI owns mutation
 * through reducers and passes new objects back to `buildTradeQuery`.
 * Dropped PoE1-only members: heist wings, sentinel charge, veiled, item editor
 * selection / temp augment storage.
 */
import type { BaseType } from "../assets/data";
import type { ItemCategory } from "../parser/meta";
import type { ItemInfluence, ParsedItem } from "../parser/parsed-item";
import type { StatCalculated } from "../parser/modifiers";

export interface FilterPreset {
  id: string;
  filters: ItemFilters;
  stats: StatFilter[];
}

export interface SearchFilter {
  name?: string;
  nameTrade?: string;
  baseType?: string;
  baseTypeTrade?: string;
  category?: ItemCategory;
}

export type ListingType = "any" | "online" | "securable" | "available";

export interface ItemFilters {
  searchExact: SearchFilter;
  searchRelaxed?: SearchFilter & { disabled: boolean };
  discriminator?: { value?: string; trade: string };
  rarity?: { value: string };
  socketNumber?: FilterNumeric;
  linkedSockets?: FilterNumeric;
  whiteSockets?: FilterNumeric;
  augmentSockets?: FilterNumeric;
  corrupted?: { value: boolean; exact?: boolean };
  fractured?: { value: boolean };
  mirrored?: { disabled: boolean };
  sanctified?: { disabled: boolean };
  foil?: { disabled: boolean };
  influences?: Array<{ value: ItemInfluence; disabled: boolean }>;
  quality?: FilterNumeric;
  gemLevel?: FilterNumeric;
  mapTier?: FilterNumeric;
  mapBlighted?: { value: NonNullable<ParsedItem["mapBlighted"]> };
  itemLevel?: FilterNumeric;
  stackSize?: FilterNumeric;
  unidentified?: { value: true; disabled: boolean };
  unidentifiedTier?: { value: number; disabled: boolean };
  awardedAscendancyPoints?: FilterNumeric;
  ultimatumHint?: {
    value: "Victorious" | "Cowardly" | "Deadly";
    disabled: boolean;
  };
  areaLevel?: FilterNumeric;
  trade: {
    listingType: ListingType;
    listed: string | undefined;
    currency: string | undefined;
    league: string;
    collapseListings: "api" | "app";
  };
  requires?: {
    level?: FilterNumeric;
    str?: FilterNumeric;
    dex?: FilterNumeric;
    int?: FilterNumeric;
  };
}

export interface FilterNumeric {
  value: number;
  max?: number | undefined;
  disabled: boolean;
}

export interface StatFilterRoll {
  value: number;
  min: number | "" | undefined; // mutable by UI
  max: number | "" | undefined; // mutable by UI
  default: { min: number; max: number };
  bounds?: { min: number; max: number };
  tradeInvert?: boolean;
  dp: boolean;
  isNegated: boolean;
  goodness?: number;
}

export interface StatFilter {
  tradeId: string[];
  statRef: string;
  text: string;
  tag: FilterTag;
  oils?: string[];
  sources: StatCalculated["sources"];
  roll?: StatFilterRoll;
  option?: { value: number }; // mutable by UI
  hidden?: string;
  disabled: boolean; // mutable by UI
  additionalInfo?: {
    /**
     * Elemental DPS sub-filters (fire/cold/lightning), keyed by
     * `ELEMENTAL_INFO_KEYS[ItemIsElementalModifier.X]`. Lets the UI switch the
     * Elemental DPS row to a single element (copy the roll into `roll`).
     */
    elementalInfo?: Record<string, StatFilterRoll>;
    emptyModifierInfo?: Record<ItemHasEmptyModifier, number>;
  };
  editorAdded?: BaseType;
}

/** Synthetic trade ids handled by the query builder (not real trade stat ids). */
export const INTERNAL_TRADE_IDS: readonly string[] = [
  "item.has_empty_modifier",
  "item.rarity_magic",
  "item.base_percentile",
  "item.armour",
  "item.evasion_rating",
  "item.energy_shield",
  "item.block",
  "item.total_dps",
  "item.physical_dps",
  "item.elemental_dps",
  "item.crit",
  "item.aps",
  "item.spirit",
  "item.reload_time",
  "item.map_revives",
  "item.map_pack_size",
  "item.map_drop_chance",
  "item.map_item_rarity",
  "item.map_magic_monsters",
  "item.map_rare_monsters",
  "item.map_gold",
  "item.runic_ward",
  "item.duplicates",
  "item.has_elemental_affix",
  "item.has_elemental_fire_affix",
  "item.has_elemental_cold_affix",
  "item.has_elemental_lightning_affix",
];

/** Which element the Elemental DPS filter is restricted to (`StatFilter.option.value`). */
export enum ItemIsElementalModifier {
  Any = 0,
  Fire = 1,
  Cold = 2,
  Lightning = 3,
}

/** Keys of `additionalInfo.elementalInfo`, indexed by `ItemIsElementalModifier`. */
export const ELEMENTAL_INFO_KEYS: readonly string[] = [
  "item.elemental_dps",
  "item.has_elemental_fire_affix",
  "item.has_elemental_cold_affix",
  "item.has_elemental_lightning_affix",
];

export enum ItemHasEmptyModifier {
  Any = 0,
  Prefix = 1,
  Suffix = 2,
}

export enum FilterTag {
  Pseudo = "pseudo",
  Explicit = "explicit",
  Implicit = "implicit",
  Crafted = "crafted",
  Enchant = "enchant",
  Scourge = "scourge",
  Fractured = "fractured",
  Corrupted = "corrupted",
  Synthesised = "synthesised",
  Eldritch = "eldritch",
  Variant = "variant",
  Property = "property",
  Shaper = "explicit-shaper",
  Elder = "explicit-elder",
  Crusader = "explicit-crusader",
  Hunter = "explicit-hunter",
  Redeemer = "explicit-redeemer",
  Warlord = "explicit-warlord",
  Delve = "explicit-delve",
  Unveiled = "explicit-veiled",
  Incursion = "explicit-incursion",
  Augment = "rune",
  AddedAugment = "added-rune",
  Desecrated = "desecrated",
  Skill = "skill",
  Mutated = "mutated",
}

/** Mutable working set shared by the stat-filter builders. */
export interface FiltersCreationContext {
  readonly item: ParsedItem;
  readonly searchInRange: number;
  filters: StatFilter[];
  statsByType: StatCalculated[];
}
