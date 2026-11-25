/**
 * Section-parser pipeline: each section is consumed by at most one parser and
 * each parser consumes at most one section. Ported from Exiled Exchange 2
 * (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts `parsers` +
 * `parseClipboard`. See NOTICE.
 *
 * Dropped PoE1-only parsers (Heist blueprint, Atzoatl rooms, Mirrored Tablet,
 * Filled Coffin) - none of those bases exist in the bundled PoE2 data.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { itemTextToSections } from "./item-text-sections";
import {
  parseCategoryByHelpText,
  normalizeName,
  parseExceptional,
  parseRuneforged,
  parseSuperior,
  parseSynthesised,
  parseUnidentified,
} from "./parser-name-normalizers";
import { parseNamePlate } from "./parser-header-section";
import { calcBasePercentile, findInDatabase, pickCorrectVariant } from "./parser-database-lookup";
import {
  parseGem,
  parseItemLevel,
  parseRequirements,
  parseStackSize,
  parseTalismanTier,
} from "./parser-basic-properties";
import { parseArmour, parseCaster, parseWeapon } from "./parser-combat-properties";
import {
  parseCharmSlots,
  parseCorrupted,
  parseFlask,
  parseFoil,
  parseInfluence,
  parseJewelery,
  parseMirrored,
  parsePriceNote,
  parseSanctified,
  parseSentinelCharge,
  parseSpirit,
  parseTimelostRadius,
} from "./parser-misc-sections";
import { parseMap, parseWaystone, parseBlightedMap } from "./parser-map-sections";
import { parseAreaLevel, parseLogbookArea, parseTrials } from "./parser-endgame-sections";
import {
  applyElementalAdded,
  parseFractured,
  parseModifiers,
  transformToLegacyModifiers,
} from "./parser-modifiers-section";
import { applyAugmentSockets, parseAugmentSockets, parseSockets } from "./parser-augment-sockets";
import { isModInfoLine } from "./advanced-mod-desc";
import type { ParsedItem } from "./parsed-item";
import { err, type ParserFn, type Result, type VirtualParserFn } from "./parser-types";

const parsers: Array<ParserFn | { virtual: VirtualParserFn }> = [
  parseUnidentified,
  { virtual: parseSuperior },
  { virtual: parseExceptional },
  { virtual: parseRuneforged },
  parseSynthesised,
  parseCategoryByHelpText,
  { virtual: normalizeName },
  { virtual: findInDatabase },
  // -----------
  parseItemLevel,
  parseRequirements,
  parseTalismanTier,
  parseGem,
  parseArmour,
  parseWeapon,
  parseCaster,
  parseFlask,
  parseJewelery,
  parseCharmSlots,
  parseSpirit,
  parsePriceNote,
  parseTimelostRadius,
  parseStackSize,
  parseCorrupted,
  parseFoil,
  parseInfluence,
  parseMap,
  parseWaystone,
  parseSockets,
  parseAugmentSockets,
  parseTrials,
  parseAreaLevel,
  parseMirrored,
  parseSanctified,
  parseSentinelCharge,
  parseLogbookArea,
  parseLogbookArea,
  parseLogbookArea,
  parseModifiers, // enchant
  parseModifiers, // augment
  parseModifiers, // implicit
  parseModifiers, // grant skill
  parseModifiers, // explicit
  { virtual: transformToLegacyModifiers },
  { virtual: parseFractured },
  { virtual: parseBlightedMap },
  { virtual: applyAugmentSockets },
  { virtual: applyElementalAdded },
  { virtual: pickCorrectVariant },
  { virtual: calcBasePercentile },
];

/** Parse raw item text. Errors are returned as `item.*` codes, may also throw. */
export function parseClipboard(clipboard: string): Result<ParsedItem> {
  let sections = itemTextToSections(clipboard);
  if (!sections.length) return err("item.parse_error");

  if (sections[0][2] === _$.CANNOT_USE_ITEM) {
    sections[0].pop(); // remove CANNOT_USE_ITEM line
    sections[1].unshift(...sections[0]); // prepend item class & rarity into second section
    sections.shift(); // remove first section where CANNOT_USE_ITEM line was
  }
  const parsed = parseNamePlate(sections[0]);
  if (!parsed.ok) return parsed;

  sections.shift();
  parsed.value.rawText = clipboard;
  parsed.value.hasAdvancedInfo = sections.some((s) => s.some(isModInfoLine));

  for (const parser of parsers) {
    if (typeof parser === "object") {
      const error = parser.virtual(parsed.value);
      if (error) return error;
      continue;
    }
    for (const section of sections) {
      const result = parser(section, parsed.value);
      if (result === "SECTION_PARSED") {
        sections = sections.filter((s) => s !== section);
        break;
      } else if (result === "PARSER_SKIPPED") {
        break;
      }
    }
  }
  return parsed;
}
