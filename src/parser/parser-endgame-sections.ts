/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$, STAT_BY_MATCH_STR } from "../assets/data";
import { ModifierType } from "./modifiers";
import { tryParseTranslation } from "./stat-translations";
import { ParsedItem } from "./parsed-item";
import { ParsedModifier, parseModType } from "./advanced-mod-desc";

export function parseTrials(section: string[], item: ParsedItem) {
  if (item.info.refName !== "Djinn Barya" && item.info.refName !== "Inscribed Ultimatum") {
    return "PARSER_SKIPPED";
  }

  parseAreaLevelNested(section, item);
  if (!item.areaLevel) {
    return "SECTION_SKIPPED";
  }
  item.trials = {};

  for (const line of section) {
    if (line.startsWith(_$.TRIAL_COUNT)) {
      item.trials.numberOfTrials = Number(line.slice(_$.TRIAL_COUNT.length));
    } else if (item.info.refName === "Inscribed Ultimatum") {
      if (line.startsWith(_$.ULTIMATUM_VICTORIOUS)) {
        item.trials.ultimatumHint = "Victorious";
      } else if (line.startsWith(_$.ULTIMATUM_COWARDLY)) {
        item.trials.ultimatumHint = "Cowardly";
      } else if (line.startsWith(_$.ULTIMATUM_DEADLY)) {
        item.trials.ultimatumHint = "Deadly";
      }
    }
  }

  return "SECTION_PARSED";
}

export function parseAreaLevelNested(section: string[], item: ParsedItem) {
  for (const line of section) {
    if (line.startsWith(_$.AREA_LEVEL)) {
      item.areaLevel = Number(line.slice(_$.AREA_LEVEL.length));
      break;
    }
  }
}

export function parseAreaLevel(section: string[], item: ParsedItem) {
  if (
    item.info.refName !== "Chronicle of Atzoatl" &&
    item.info.refName !== "Expedition Logbook" &&
    item.info.refName !== "Mirrored Tablet" &&
    item.info.refName !== "Forbidden Tome"
  )
    return "PARSER_SKIPPED";

  parseAreaLevelNested(section, item);

  return item.areaLevel ? "SECTION_PARSED" : "SECTION_SKIPPED";
}

export function parseLogbookArea(section: string[], item: ParsedItem) {
  if (item.info.refName !== "Expedition Logbook") return "PARSER_SKIPPED";
  if (section.length < 3) return "SECTION_SKIPPED";

  // skip Area, parse Faction
  const faction = STAT_BY_MATCH_STR(section[1]);
  if (!faction) return "SECTION_SKIPPED";

  const areaMods: ParsedModifier[] = [
    {
      info: { tags: [], type: ModifierType.Pseudo },
      stats: [
        {
          stat: faction.stat,
          translation: faction.matcher,
        },
      ],
    },
  ];

  const { modType, lines } = parseModType(section.slice(2));
  for (const line of lines) {
    const found = tryParseTranslation({ string: line, unscalable: false }, modType, undefined);
    if (found) {
      areaMods.push({
        info: { tags: [], type: modType },
        stats: [found],
      });
    }
  }

  areaMods.shift();
  if (areaMods.length) {
    if (!item.logbookAreaMods) {
      item.logbookAreaMods = [areaMods];
    } else {
      item.logbookAreaMods.push(areaMods);
    }
  }

  return "SECTION_PARSED";
}
