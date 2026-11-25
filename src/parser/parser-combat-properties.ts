/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { getRollOrMinmaxAvg } from "./stat-translations";
import { ItemCategory } from "./meta";
import { ParsedItem } from "./parsed-item";
import { SectionParseResult } from "./parser-types";
import { parseQualityNested } from "./parser-basic-properties";

export function parseArmour(section: string[], item: ParsedItem) {
  let isParsed: SectionParseResult = "SECTION_SKIPPED";

  for (const line of section) {
    if (line.startsWith(_$.ARMOUR)) {
      item.armourAR = parseInt(line.slice(_$.ARMOUR.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.EVASION)) {
      item.armourEV = parseInt(line.slice(_$.EVASION.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.ENERGY_SHIELD)) {
      item.armourES = parseInt(line.slice(_$.ENERGY_SHIELD.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.BLOCK_CHANCE)) {
      item.armourBLOCK = parseInt(line.slice(_$.BLOCK_CHANCE.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }

    if (line.startsWith(_$.RUNIC_WARD)) {
      item.armourRW = parseInt(line.slice(_$.RUNIC_WARD.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }
  }

  if (isParsed === "SECTION_PARSED") {
    parseQualityNested(section, item);
  }
  if (item.rarity === "Unique") {
    // undo everything
    item.armourAR = undefined;
    item.armourEV = undefined;
    item.armourES = undefined;
    item.armourRW = undefined; // ? maybe not ?
    item.armourBLOCK = undefined;
  }

  return isParsed;
}

/** "10-20, 5-8" -> sum of range averages (ranges split on the client hyphen). */
function sumDamageRanges(text: string): number {
  return text
    .split(", ")
    .map((element) =>
      getRollOrMinmaxAvg(
        element.split(_$.HYPHEN).map((str) => parseInt(str.replace(/[^\d]/g, ""), 10)),
      ),
    )
    .reduce((sum, x) => sum + x, 0);
}

export function parseWeapon(section: string[], item: ParsedItem) {
  let isParsed: SectionParseResult = "SECTION_SKIPPED";

  for (const line of section) {
    if (line.startsWith(_$.CRIT_CHANCE)) {
      // No regex since it can have decimals
      item.weaponCRIT = parseFloat(line.slice(_$.CRIT_CHANCE.length));
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.ATTACK_SPEED)) {
      // No regex since it can have decimals
      item.weaponAS = parseFloat(line.slice(_$.ATTACK_SPEED.length));
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.PHYSICAL_DAMAGE)) {
      item.weaponPHYSICAL = getRollOrMinmaxAvg(
        line
          .slice(_$.PHYSICAL_DAMAGE.length)
          .split(_$.HYPHEN)
          .map((str) => parseInt(str.replace(/[^\d]/g, ""), 10)),
      );
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.ELEMENTAL_DAMAGE)) {
      item.weaponELEMENTAL = sumDamageRanges(line.slice(_$.ELEMENTAL_DAMAGE.length));

      isParsed = "SECTION_PARSED";
      continue;
    }
    if (
      line.startsWith(_$.FIRE_DAMAGE) ||
      line.startsWith(_$.COLD_DAMAGE) ||
      line.startsWith(_$.LIGHTNING_DAMAGE)
    ) {
      const prefix = [_$.FIRE_DAMAGE, _$.COLD_DAMAGE, _$.LIGHTNING_DAMAGE].find((p) =>
        line.startsWith(p),
      )!;
      // single-element lines add on top of any "Elemental Damage:" total
      item.weaponELEMENTAL =
        (item.weaponELEMENTAL ?? 0) + sumDamageRanges(line.slice(prefix.length));
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.RELOAD_SPEED)) {
      // No regex since it can have decimals
      item.weaponRELOAD = parseFloat(line.slice(_$.RELOAD_SPEED.length));
      isParsed = "SECTION_PARSED";
      continue;
    }
    if (line.startsWith(_$.BASE_SPIRIT)) {
      item.weaponSPIRIT = parseInt(line.slice(_$.BASE_SPIRIT.length), 10);
      isParsed = "SECTION_PARSED";
      continue;
    }
  }

  if (isParsed === "SECTION_PARSED") {
    parseQualityNested(section, item);
  }

  if (item.rarity === "Unique") {
    // undo everything
    item.weaponELEMENTAL = undefined;
    item.weaponAS = undefined;
    item.weaponPHYSICAL = undefined;
    item.weaponCOLD = undefined;
    item.weaponLIGHTNING = undefined;
    item.weaponFIRE = undefined;
    item.weaponCRIT = undefined;
    item.weaponRELOAD = undefined;
    item.weaponSPIRIT = undefined;
  }

  return isParsed;
}

export function parseCaster(section: string[], item: ParsedItem) {
  if (
    item.category !== ItemCategory.Wand &&
    item.category !== ItemCategory.Sceptre &&
    item.category !== ItemCategory.Staff
  )
    return "PARSER_SKIPPED";

  if (section.length === 1 && section[0].startsWith(_$.QUALITY)) {
    parseQualityNested(section, item);
    return "SECTION_PARSED";
  }

  return "SECTION_SKIPPED";
}
