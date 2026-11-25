/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { ModifierType } from "./modifier-type";
import { removeLinesEnding } from "./parser-utils";
import {
  DESECRATED_LINE,
  FRACTURED_LINE,
  CRAFTED_LINE,
  ENCHANT_LINE,
  IMPLICIT_LINE,
  SCOURGE_LINE,
  AUGMENT_LINE,
  ADDED_AUGMENT_LINE,
} from "./advanced-mod-types";

export function isModInfoLine(line: string): boolean {
  return line.startsWith("{") && line.endsWith("}");
}

interface GroupedModLines {
  modLine: string;
  statLines: string[];
}

export function* groupLinesByMod(lines: string[]): Generator<GroupedModLines, void> {
  if (!lines.length || !isModInfoLine(lines[0])) {
    return;
  }

  let last: GroupedModLines | undefined;
  for (const line of lines) {
    if (!isModInfoLine(line)) {
      last!.statLines.push(line);
    } else {
      if (last) {
        yield last;
      }
      last = { modLine: line, statLines: [] };
    }
  }
  yield last!;
}

export function parseModType(lines: string[]): {
  modType: ModifierType;
  lines: string[];
} {
  let modType: ModifierType;
  if (lines[0] === _$.VEILED_PREFIX || lines[0] === _$.VEILED_SUFFIX) {
    modType = ModifierType.Veiled;
  } else if (lines.some((line) => line.endsWith(SCOURGE_LINE))) {
    modType = ModifierType.Scourge;
    lines = removeLinesEnding(lines, SCOURGE_LINE);
  } else if (lines.some((line) => line.endsWith(ENCHANT_LINE))) {
    modType = ModifierType.Enchant;
    lines = removeLinesEnding(lines, ENCHANT_LINE);
  } else if (lines.some((line) => line.endsWith(IMPLICIT_LINE))) {
    modType = ModifierType.Implicit;
    lines = removeLinesEnding(lines, IMPLICIT_LINE);
  } else if (lines.some((line) => line.endsWith(FRACTURED_LINE))) {
    modType = ModifierType.Fractured;
    lines = removeLinesEnding(lines, FRACTURED_LINE);
  } else if (lines.some((line) => line.endsWith(CRAFTED_LINE))) {
    modType = ModifierType.Crafted;
    lines = removeLinesEnding(lines, CRAFTED_LINE);
  } else if (lines.some((line) => line.endsWith(AUGMENT_LINE))) {
    modType = ModifierType.Augment;
    lines = removeLinesEnding(lines, AUGMENT_LINE);
  } else if (lines.some((line) => line.endsWith(ADDED_AUGMENT_LINE))) {
    modType = ModifierType.AddedAugment;
    lines = removeLinesEnding(lines, ADDED_AUGMENT_LINE);
  } else if (lines.some((line) => line.endsWith(DESECRATED_LINE))) {
    modType = ModifierType.Desecrated;
    lines = removeLinesEnding(lines, DESECRATED_LINE);
  } else {
    modType = ModifierType.Explicit;
  }

  return { modType, lines };
}

// stat values internally stored as ints,
// this is the most common formatter
