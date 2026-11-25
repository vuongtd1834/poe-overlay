/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CATALYST_TO_TAG, CATALYST_TYPES, CLIENT_STRINGS as _$ } from "../assets/data";
import { GEM, ItemCategory } from "./meta";
import { ItemRarity, ParsedItem } from "./parsed-item";

export function parseItemLevel(section: string[], item: ParsedItem) {
  let prefix = _$.ITEM_LEVEL;
  if (item.info.refName === "Filled Coffin") {
    prefix = _$.CORPSE_LEVEL;
  }

  for (const line of section) {
    if (line.startsWith(prefix)) {
      item.itemLevel = Number(line.slice(prefix.length));
      return "SECTION_PARSED";
    }
  }
  return "SECTION_SKIPPED";
}

export function parseRequirements(section: string[], item: ParsedItem) {
  if (!section[0].startsWith(_$.REQUIRES)) {
    return "SECTION_SKIPPED";
  }

  if (item.category && GEM.has(item.category)) {
    return "SECTION_SKIPPED";
  }

  const match = section[0].match(_$.REQUIRES_LINE);
  // TODO: remove once validated in other langs
  if (!match) {
    throw new Error("Failed to parse requirements");
  }

  item.requires = {
    level: parseInt(match.groups!.level ?? "0"),
    str: parseInt(match.groups!.str ?? "0"),
    dex: parseInt(match.groups!.dex ?? "0"),
    int: parseInt(match.groups!.int ?? "0"),
  };

  return "SECTION_PARSED";
}

export function parseTalismanTier(section: string[], item: ParsedItem) {
  if (section[0].startsWith(_$.TALISMAN_TIER)) {
    item.talismanTier = Number(section[0].slice(_$.TALISMAN_TIER.length));
    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseGem(section: string[], item: ParsedItem) {
  if (
    item.category !== ItemCategory.Gem &&
    item.category !== ItemCategory.MetaGem &&
    item.category !== ItemCategory.UncutGem
  ) {
    return "PARSER_SKIPPED";
  }

  const gemLevelLineNumber =
    item.category === ItemCategory.Gem || item.category === ItemCategory.MetaGem ? 1 : 0;

  if (section[gemLevelLineNumber]?.startsWith(_$.GEM_LEVEL)) {
    // "Level: 20 (Max)"
    item.gemLevel = parseInt(section[gemLevelLineNumber].slice(_$.GEM_LEVEL.length), 10);

    parseQualityNested(section, item);

    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseStackSize(section: string[], item: ParsedItem) {
  if (
    item.rarity !== ItemRarity.Normal &&
    item.category !== ItemCategory.Currency &&
    item.category !== ItemCategory.DivinationCard &&
    item.category !== ItemCategory.MapFragment
  ) {
    return "PARSER_SKIPPED";
  }
  if (section[0].startsWith(_$.STACK_SIZE)) {
    // Portal Scroll "Stack Size: 2[localized separator]448/40"
    const [value, max] = section[0]
      .slice(_$.STACK_SIZE.length)
      .replace(/[^\d/]/g, "")
      .split("/")
      .map(Number);
    if (item.info.refName !== "Idol of Estazunti") {
      item.stackSize = { value, max };
    }

    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseQualityNested(section: string[], item: ParsedItem) {
  for (const line of section) {
    if (line.startsWith(_$.QUALITY)) {
      // "Quality: +20% (augmented)"
      item.quality = parseInt(line.slice(_$.QUALITY.length), 10);

      if (
        item.category === ItemCategory.Ring ||
        item.category === ItemCategory.Amulet ||
        item.category === ItemCategory.Jewel
      ) {
        const catalysts =
          item.category === ItemCategory.Jewel ? CATALYST_TYPES.Refined : CATALYST_TYPES.Normal;
        for (const catalyst of catalysts) {
          for (const tag of CATALYST_TO_TAG[catalyst.tags[1]]) {
            if (line.includes(tag)) {
              item.qualityType = catalyst.tags[1];
              return;
            }
          }
        }
      }
      return;
    }
  }
}
