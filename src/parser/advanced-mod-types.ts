/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import type { ParsedStat } from "./stat-translations";
import type { ModifierType } from "./modifier-type";

export const SCOURGE_LINE = " (scourge)";
export const AUGMENT_LINE = " (rune)";
export const ADDED_AUGMENT_LINE = " (added rune)";
export const ENCHANT_LINE = " (enchant)";
export const IMPLICIT_LINE = " (implicit)";
export const DESECRATED_LINE = " (desecrated)";
export const CRAFTED_LINE = " (crafted)";
export const FRACTURED_LINE = " (fractured)";

export interface ParsedModifier {
  info: ModifierInfo;
  stats: ParsedStat[];
}

export interface ModifierInfo {
  type: ModifierType;
  generation?: "suffix" | "prefix" | "corrupted" | "eldritch" | "mutated";
  name?: string;
  tier?: number;
  rank?: number;
  tags: string[];
  rollIncr?: number;
  addedIncr?: boolean;
  hybridWithRef?: Set<string>;
}
