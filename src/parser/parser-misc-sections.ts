/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { ItemCategory } from "./meta";
import { ItemInfluence, ItemRarity, ParsedItem } from "./parsed-item";
import { SectionParseResult } from "./parser-types";
import { parseQualityNested } from "./parser-basic-properties";

export function parseCorrupted(section: string[], item: ParsedItem) {
  if (section[0].trim() === _$.CORRUPTED || section[0].trim() === _$.DOUBLE_CORRUPTED) {
    item.isCorrupted = true;
    return "SECTION_PARSED";
  } else if (section[0] === _$.UNMODIFIABLE) {
    item.isCorrupted = true;
    item.isUnmodifiable = true;
    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseFoil(section: string[], item: ParsedItem) {
  if (item.rarity !== ItemRarity.Unique) {
    return "PARSER_SKIPPED";
  }
  if (section[0] === _$.FOIL_UNIQUE) {
    item.isFoil = true;
    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseInfluence(section: string[], item: ParsedItem) {
  if (section.length <= 2) {
    const countBefore = item.influences.length;

    for (const line of section) {
      switch (line) {
        case _$.INFLUENCE_CRUSADER:
          item.influences.push(ItemInfluence.Crusader);
          break;
        case _$.INFLUENCE_ELDER:
          item.influences.push(ItemInfluence.Elder);
          break;
        case _$.INFLUENCE_SHAPER:
          item.influences.push(ItemInfluence.Shaper);
          break;
        case _$.INFLUENCE_HUNTER:
          item.influences.push(ItemInfluence.Hunter);
          break;
        case _$.INFLUENCE_REDEEMER:
          item.influences.push(ItemInfluence.Redeemer);
          break;
        case _$.INFLUENCE_WARLORD:
          item.influences.push(ItemInfluence.Warlord);
          break;
      }
    }

    if (countBefore < item.influences.length) {
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}

export function parseMirrored(section: string[], item: ParsedItem) {
  if (section.length === 1) {
    if (section[0] === _$.MIRRORED) {
      item.isMirrored = true;
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}

export function parseSanctified(section: string[], item: ParsedItem) {
  if (section.length === 1) {
    if (section[0] === _$.SANCTIFIED) {
      item.isSanctified = true;
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}

export function parseFlask(section: string[], item: ParsedItem) {
  // the purpose of this parser is to "consume" flask buffs
  // so they are not recognized as modifiers

  let isParsed: SectionParseResult = "SECTION_SKIPPED";

  for (const line of section) {
    if (_$.FLASK_CHARGES.test(line)) {
      isParsed = "SECTION_PARSED";
      break;
    }
  }

  if (isParsed) {
    parseQualityNested(section, item);
  }

  return isParsed;
}

export function parseJewelery(section: string[], item: ParsedItem) {
  if (
    item.category !== ItemCategory.Amulet &&
    item.category !== ItemCategory.Ring &&
    item.category !== ItemCategory.Belt
  ) {
    return "PARSER_SKIPPED";
  }

  for (const line of section) {
    if (line.startsWith(_$.QUALITY.substring(0, _$.QUALITY.indexOf(":")))) {
      return "SECTION_PARSED";
    }
  }

  return "SECTION_SKIPPED";
}

export function parseCharmSlots(section: string[], item: ParsedItem) {
  // the purpose of this parser is to "consume" charm slot 1 sections
  // so they are not recognized as modifiers
  if (item.category !== ItemCategory.Belt) return "PARSER_SKIPPED";

  let isParsed: SectionParseResult = "SECTION_SKIPPED";

  for (const line of section) {
    if (line.startsWith(_$.CHARM_SLOTS)) {
      isParsed = "SECTION_PARSED";
      break;
    }
  }

  return isParsed;
}

export function parseSpirit(section: string[], item: ParsedItem) {
  // the purpose of this parser is to "consume" Spirit: 100 sections
  // so they are not recognized as modifiers
  if (item.category !== ItemCategory.Sceptre) return "PARSER_SKIPPED";

  let isParsed: SectionParseResult = "SECTION_SKIPPED";

  for (const line of section) {
    if (line.startsWith(_$.BASE_SPIRIT)) {
      isParsed = "SECTION_PARSED";
      break;
    }
  }

  return isParsed;
}

export function parsePriceNote(section: string[], item: ParsedItem) {
  for (const line of section) {
    if (line.startsWith(_$.PRICE_NOTE)) {
      item.note = line.slice(_$.PRICE_NOTE.length);
      return "SECTION_PARSED";
    }
  }

  return "SECTION_SKIPPED";
}

export function parseTimelostRadius(section: string[], item: ParsedItem) {
  if (item.category !== ItemCategory.Jewel) return "PARSER_SKIPPED";
  for (const line of section) {
    if (line.startsWith(_$.TIMELESS_RADIUS)) {
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}

export function parseSentinelCharge(section: string[], item: ParsedItem) {
  if (item.category !== ItemCategory.Sentinel) return "PARSER_SKIPPED";

  if (section.length === 1) {
    if (section[0].startsWith(_$.SENTINEL_CHARGE)) {
      item.sentinelCharge = parseInt(section[0].slice(_$.SENTINEL_CHARGE.length), 10);
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}
