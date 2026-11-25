/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import { ItemCategory } from "../../parser/meta";

export interface StatMatcher {
  string: string;
  advanced?: string;
  negate?: true;
  value?: number;
  oils?: string; // Amulet anointment
}

export interface StatTier {
  ilvl: number;
  id: string;
  name: string;
  values: number[][];
  items: string[];
}

export interface StatTierMod {
  id: string;
  generation?: string;
  items: {
    [type: string]: number;
  };
  mods: StatTier[];
}

export enum StatBetter {
  NegativeRoll = -1,
  PositiveRoll = 1,
  NotComparable = 0,
}

export interface Stat {
  ref: string;
  dp?: true;
  matchers: StatMatcher[];
  better: StatBetter;
  fromAreaMods?: true;
  fromUberAreaMods?: true;
  fromHeistAreaMods?: true;
  anointments?: Array<{ roll: number; oils: string }>; // Ring anointments
  trade: {
    inverted?: true;
    option?: true;
    count?: true;
    ids: {
      [type: string]: string[];
    };
  };
}

export interface DropEntry {
  query: string[];
  items: string[];
}

export interface BaseType {
  name: string;
  refName: string;
  namespace: "DIVINATION_CARD" | "CAPTURED_BEAST" | "UNIQUE" | "ITEM" | "GEM";
  icon: string;
  w?: number;
  h?: number;
  tradeTag?: string;
  tradeDisc?: string;
  disc?: {
    propAR?: true;
    propEV?: true;
    propES?: true;
    hasImplicit?: { ref: Stat["ref"] };
    hasExplicit?: { ref: Stat["ref"] };
    sectionText?: string;
    mapTier?: "W" | "Y" | "R";
  };
  // extra info
  craftable?: {
    category: ItemCategory;
    corrupted?: true;
    uniqueOnly?: true;
  };
  unique?: {
    base: BaseType["refName"];
    fixedStats?: string[];
  };
  map?: {
    screenshot?: string;
    tier?: number;
  };
  gem?: {
    vaal?: true;
    awakened?: true;
    transfigured?: true;
    normalVariant?: BaseType["refName"];
  };
  armour?: {
    ar?: [min: number, max: number];
    ev?: [min: number, max: number];
    es?: [min: number, max: number];
  };
  augment?: AugmentLineData[];
  tags: string[];
}

export interface AugmentLineData {
  categories: ItemCategory[];
  string: string;
  values: number[];
  tradeId?: string[];
}

export interface Filter {
  id: string;
  value: {
    weight: number;
  };
  disabled: boolean;
}

export interface ItemCategoryToEmptyPrefix {
  [id: string]: {
    filters: Filter[];
    type: "not";
    disabled?: boolean;
  };
}

export interface AugmentSingleValue {
  [id: string]: {
    augment: string;
    baseStat: string;
    values: number[];
    id: string;
    type: "armour" | "weapon";
  };
}

export interface AugmentData {
  augment: string;
  refName: string;
  baseStat: string;
  values: number[];
  id: string;
  categories: ItemCategory[];
  icon: string;
}
/**
 * Key for each augment, Iron, Lesser Rebirth, Soul core of xx
 *
 * Value is each option that the value could be for, ie stat for armour or weapon.
 */
export interface AugmentDataByAugment {
  [augment: string]: AugmentData[] | undefined;
}
export interface AugmentDataByTradeId {
  [tradeId: string]:
    | Array<{
        refName: string;
        augment: string;
        baseStat: string;
        values: number[];
        id: string;
        categories: ItemCategory[];
        icon: string;
      }>
    | undefined;
}

export interface AugmentGroup<T> {
  Rune: {
    Lesser: T[];
    Normal: T[];
    Greater: T[];
    Perfect: T[];
    Other: T[];
  };
  Legacy: T[];
  SoulCore: {
    Normal: T[];
    Special: T[];
  };
  Idol: T[];
  Other: T[];
}

export interface CatalystGroup<T> {
  Normal: T;
  Refined: T;
}

export type { TranslationDict } from "./translation-dict-interface";
