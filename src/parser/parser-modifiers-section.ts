/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { BaseType, CLIENT_STRINGS as _$ } from "../assets/data";
import { ModifierType, sumStatsByModType } from "./modifiers";
import { linesToStatStrings, tryParseTranslation } from "./stat-translations";
import { ItemCategory } from "./meta";
import { ItemRarity, ParsedItem } from "./parsed-item";
import {
  AUGMENT_LINE,
  ENCHANT_LINE,
  ModifierInfo,
  ParsedModifier,
  groupLinesByMod,
  isModInfoLine,
  parseModInfoLine,
  parseModType,
} from "./advanced-mod-desc";
import { ParserState } from "./parser-types";

export function parseModifiers(section: string[], item: ParsedItem) {
  if (
    item.rarity !== ItemRarity.Normal &&
    item.rarity !== ItemRarity.Magic &&
    item.rarity !== ItemRarity.Rare &&
    item.rarity !== ItemRarity.Unique
  ) {
    return "PARSER_SKIPPED";
  }

  const recognizedLine = section.find(
    (line) =>
      line.endsWith(ENCHANT_LINE) ||
      line.endsWith(AUGMENT_LINE) ||
      line.startsWith(_$.GRANTS_SKILL) ||
      isModInfoLine(line),
  );

  if (!recognizedLine) {
    return "SECTION_SKIPPED";
  }

  if (isModInfoLine(recognizedLine)) {
    for (const { modLine, statLines } of groupLinesByMod(section)) {
      const { modType, lines } = parseModType(statLines);

      const modInfo = parseModInfoLine(modLine, modType);
      if (item.category === ItemCategory.Relic && modInfo.type === ModifierType.Explicit) {
        modInfo.type = ModifierType.Sanctum;
      }
      parseStatsFromMod(lines, item, { info: modInfo, stats: [] });

      if (modType === ModifierType.Veiled) {
        item.isVeiled = true;
      }
    }
  } else {
    const { lines } = parseModType(section);
    const modInfo: ModifierInfo = {
      type: recognizedLine.endsWith(ENCHANT_LINE)
        ? ModifierType.Enchant
        : recognizedLine.startsWith(_$.GRANTS_SKILL)
          ? ModifierType.Skill
          : ModifierType.Augment,
      tags: [],
    };
    parseStatsFromMod(lines, item, { info: modInfo, stats: [] });
  }

  return "SECTION_PARSED";
}

export function parseStatsFromMod(
  lines: string[],
  item: ParsedItem,
  modifier: ParsedModifier,
  addedAugment?: BaseType,
): boolean {
  item.newMods.push(modifier);

  if (modifier.info.type === ModifierType.Veiled) {
    return true;
  }

  const statIterator = linesToStatStrings(lines);
  let stat = statIterator.next();
  while (!stat.done) {
    if (item.info.refName === "From Nothing") {
      stat.value.string = stat.value.string.replace("()", "");
    }

    const parsedStat = tryParseTranslation(stat.value, modifier.info.type, item.category);

    // fully skip builtin skills
    if (
      parsedStat?.stat.ref === "Grants Skill: Parry" ||
      parsedStat?.stat.ref === "Grants Skill: Raise Shield" ||
      parsedStat?.stat.ref === "Grants Skill: Spear Throw"
    ) {
      stat = statIterator.next(true);
      continue;
    }

    // const validTradeIds = parsedStat?.stat.trade.ids[
    //   modifier.info.type
    // ]?.filter((id) =>
    //   TRADE_STAT_BY_STAT_ID(
    //     id +
    //       (parsedStat.stat.trade.option
    //         ? "|" + parsedStat.translation.value
    //         : ""),
    //   ),
    // );

    // if (parsedStat && validTradeIds && validTradeIds.length) {
    if (parsedStat) {
      // keep augment basetype on the stat
      if (modifier.info.type === ModifierType.AddedAugment) {
        parsedStat.fromAddedAugment = addedAugment;
      }
      modifier.stats.push(parsedStat);

      stat = statIterator.next(true);
    } else {
      stat = statIterator.next(false);
    }
  }

  item.unknownModifiers.push(
    ...stat.value.map((line) => ({
      text: line,
      type: modifier.info.type,
    })),
  );

  return true;
}

/**
 * @deprecated
 */
export function transformToLegacyModifiers(item: ParsedItem) {
  item.statsByType = sumStatsByModType(item.newMods);
}

export function applyElementalAdded(item: ParsedItem) {
  if (item.weaponELEMENTAL && item.rarity !== "Unique") {
    const knownRefs = new Set<string>([
      "Adds # to # Lightning Damage",
      "Adds # to # Cold Damage",
      "Adds # to # Fire Damage",
    ]);

    item.statsByType.forEach((calc) => {
      if (knownRefs.has(calc.stat.ref)) {
        for (const source of calc.sources) {
          if (calc.stat.ref === "Adds # to # Lightning Damage") {
            if (item.weaponLIGHTNING) {
              item.weaponLIGHTNING = source.contributes!.value + item.weaponLIGHTNING;
            } else {
              item.weaponLIGHTNING = source.contributes!.value;
            }
          } else if (calc.stat.ref === "Adds # to # Cold Damage") {
            if (item.weaponCOLD) {
              item.weaponCOLD = source.contributes!.value + item.weaponCOLD;
            } else {
              item.weaponCOLD = source.contributes!.value;
            }
          } else if (calc.stat.ref === "Adds # to # Fire Damage") {
            if (item.weaponFIRE) {
              item.weaponFIRE = source.contributes!.value + item.weaponFIRE;
            } else {
              item.weaponFIRE = source.contributes!.value;
            }
          }
        }
      }
    });
  }
}

export function parseFractured(item: ParserState) {
  if (item.newMods.some((mod) => mod.info.type === ModifierType.Fractured)) {
    item.isFractured = true;
  }
}
