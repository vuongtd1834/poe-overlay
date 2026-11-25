/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { ModifierType } from "./modifier-type";

import type { ModifierInfo } from "./advanced-mod-types";

export * from "./advanced-mod-types";

export function parseModInfoLine(line: string, type: ModifierType): ModifierInfo {
  const [modText, xText2, xText3] = line
    .slice(1, -1)
    .split("\u2014")
    .map((_) => _.trim());

  let generation: ModifierInfo["generation"];
  let name: ModifierInfo["name"];
  let tier: ModifierInfo["tier"];
  let rank: ModifierInfo["rank"];

  if (_$.EATER_IMPLICIT.test(modText) || _$.EXARCH_IMPLICIT.test(modText)) {
    const match = modText.match(_$.EATER_IMPLICIT) ?? modText.match(_$.EXARCH_IMPLICIT)!;
    generation = "eldritch";
    switch (match.groups!.rank) {
      case _$.ELDRITCH_MOD_R1:
        rank = 1;
        break;
      case _$.ELDRITCH_MOD_R2:
        rank = 2;
        break;
      case _$.ELDRITCH_MOD_R3:
        rank = 3;
        break;
      case _$.ELDRITCH_MOD_R4:
        rank = 4;
        break;
      case _$.ELDRITCH_MOD_R5:
        rank = 5;
        break;
      case _$.ELDRITCH_MOD_R6:
        rank = 6;
        break;
    }
  } else {
    const match = modText.match(_$.MODIFIER_LINE);
    if (!match) {
      throw new Error("Invalid regex for mod info line");
    }
    if (match.groups!.type.startsWith(_$.FRACTURED_MODIFIER)) {
      match.groups!.type = match.groups!.type.slice(_$.FRACTURED_MODIFIER.length).trim();
      type = ModifierType.Fractured;
    }
    // mostly for spanish
    else if (match.groups!.type2?.startsWith(_$.FRACTURED_MODIFIER)) {
      match.groups!.type2 = match.groups!.type2.slice(_$.FRACTURED_MODIFIER.length).trim();
      type = ModifierType.Fractured;
    }

    if (match.groups!.type.startsWith(_$.DESECRATED_MODIFIER)) {
      match.groups!.type = match.groups!.type.slice(_$.DESECRATED_MODIFIER.length).trim();
      if (type !== ModifierType.Fractured) {
        type = ModifierType.Desecrated;
      }
    } else if (match.groups!.type.startsWith(_$.CRAFTED_MODIFIER)) {
      match.groups!.type = match.groups!.type.slice(_$.CRAFTED_MODIFIER.length).trim();
      if (type !== ModifierType.Fractured) {
        type = ModifierType.Crafted;
      }
    }
    // mostly for spanish
    else if (match.groups!.type2?.startsWith(_$.DESECRATED_MODIFIER)) {
      match.groups!.type2 = match.groups!.type2.slice(_$.DESECRATED_MODIFIER.length).trim();
      if (type !== ModifierType.Fractured) {
        type = ModifierType.Desecrated;
      }
    } else if (match.groups!.type2?.startsWith(_$.CRAFTED_MODIFIER)) {
      match.groups!.type2 = match.groups!.type2.slice(_$.CRAFTED_MODIFIER.length).trim();
      if (type !== ModifierType.Fractured) {
        type = ModifierType.Crafted;
      }
    }

    switch (match.groups!.type) {
      case _$.PREFIX_MODIFIER:
        generation = "prefix";
        break;
      case _$.SUFFIX_MODIFIER:
        generation = "suffix";
        break;
      case _$.CORRUPTED_MODIFIER:
      case _$.CORRUPTED_IMPLICIT:
        generation = "corrupted";
        type = ModifierType.Enchant;
        break;
      case _$.IMPLICIT_MODIFIER:
        type = ModifierType.Implicit;
        break;
      case _$.ENCHANT_MODIFIER:
        type = ModifierType.Enchant;
        break;
      case _$.VAAL_UNIQUE_MODIFIER:
        generation = "mutated";
    }

    name = match.groups!.name || undefined;
    tier = Number(match.groups!.tier) || undefined;
    rank = Number(match.groups!.rank) || undefined;
  }

  let tags: ModifierInfo["tags"];
  let rollIncr: ModifierInfo["rollIncr"];
  {
    const incrText =
      xText3 !== undefined
        ? xText3
        : xText2 !== undefined && _$.MODIFIER_INCREASED.test(xText2)
          ? xText2
          : undefined;

    const tagsText = xText2 !== undefined && incrText !== xText2 ? xText2 : undefined;

    tags = tagsText ? tagsText.split(", ") : [];
    rollIncr = incrText ? Number(_$.MODIFIER_INCREASED.exec(incrText)![1]) : undefined;
  }

  return { type, generation, name, tier, rank, tags, rollIncr };
}

export { isModInfoLine, groupLinesByMod, parseModType } from "./mod-line-grouping";
