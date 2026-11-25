/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
export enum ModifierType {
  Pseudo = "pseudo",
  Explicit = "explicit",
  Implicit = "implicit",
  Crafted = "crafted",
  Enchant = "enchant",
  Scourge = "scourge",
  Necropolis = "necropolis",
  Veiled = "veiled",
  Fractured = "fractured",
  Augment = "rune",
  AddedAugment = "added-rune",
  Sanctum = "sanctum",
  Desecrated = "desecrated",
  Skill = "skill",
}

export const EXPLICIT_MOD_TYPES = new Set([
  ModifierType.Explicit,
  ModifierType.Fractured,
  ModifierType.Veiled,
  ModifierType.Desecrated,
  ModifierType.Crafted,
  ModifierType.Sanctum,
]);

export const INTERNAL_AUGMENT_TYPES = new Set([ModifierType.Augment, ModifierType.AddedAugment]);
