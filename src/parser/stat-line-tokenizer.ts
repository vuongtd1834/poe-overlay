/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov). See NOTICE.
 * Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";

const LOCALIZED_PAREN_LEFT = /^\s*(?:\(|（)/;
const LOCALIZED_PAREN_RIGHT = /(?:\)|）)\s*$/;

export interface StatString {
  string: string;
  unscalable: boolean;
}

export function* linesToStatStrings(lines: string[]): Generator<StatString, string[], boolean> {
  const notParsedLines: string[] = [];

  let reminderString = false;

  outer: for (let start = 0; start < lines.length; start += 1) {
    if (lines[start].match(LOCALIZED_PAREN_LEFT)) {
      reminderString = true;
    }
    if (reminderString && lines[start].match(LOCALIZED_PAREN_RIGHT)) {
      reminderString = false;
      continue;
    }
    if (reminderString) {
      continue;
    }

    for (let end = start; end < lines.length; end += 1) {
      let str = lines.slice(start, end + 1).join("\n");

      const unscalable = str.endsWith(_$.UNSCALABLE_VALUE);
      if (unscalable) {
        str = str.slice(0, -_$.UNSCALABLE_VALUE.length);
      }

      const isParsed: boolean = yield { string: str, unscalable };
      if (isParsed) {
        start += end - start;
        continue outer;
      }
    }
    notParsedLines.push(lines[start]);
  }
  return notParsedLines.filter((line) => line.length);
}

const PLACEHOLDER_MAP = [
  // 0 # -> max 0 #
  [[]],
  // 1 # -> max 1 #
  [[0], []],
  // 2 # -> max 2 #
  [[0, 1], [0], [1], []],
  // 3 # -> max 2 #
  [[0, 1, 2], [1, 2], [0, 2], [0, 1], [2], [1], [0], []],
  // 4 # -> max 2 #
  [
    [0, 1, 2, 3],
    [1, 2, 3],
    [0, 2, 3],
    [0, 1, 3],
    [0, 1, 2],
    [2, 3],
    [1, 3],
    [1, 2],
    [0, 3],
    [0, 2],
    [0, 1],
    [3],
    [2],
    [1],
    [0],
    [],
  ],
];

export function* _statPlaceholderGenerator(stat: string) {
  const matches: Array<{
    roll: number;
    rollStr: string;
    decimal: boolean;
    bounds?: { min: number; max: number };
  }> = [];
  const withPlaceholders = stat
    .replaceAll("()", "") // when GGG didn't provide advanced desc, like in "Passives in Radius of Wicked Ward() can be Allocated"
    .replaceAll("(...)", "") // stat value ranges described textually (1.0 advanced copy)
    .replace(
      /(?<value>(?<!\d|\))[+-]?\d+(?:\.\d+)?)(?:\((?<min>.[^)-]*)(?:-(?<max>[^)]+))?\))?/gm,
      (_, roll: string, min?: string, max?: string) => {
        if (min != null && max == null) {
          // example: Sextant "# uses remaining", legacy rolls
          max = min;
        }

        const captured: (typeof matches)[number] = {
          roll: Number(roll),
          rollStr: roll,
          decimal: roll.includes(".") || min?.includes(".") || max?.includes(".") || false,
          bounds: { min: Number(min), max: Number(max) },
        };
        matches.push(captured);

        if (Number.isNaN(captured.bounds!.min) || Number.isNaN(captured.bounds!.max)) {
          captured.bounds = undefined;
          return min != null ? `#(${min}-${max})` : "#";
        } else {
          return "#";
        }
      },
    );

  if (matches.length < PLACEHOLDER_MAP.length) {
    for (const replacements of PLACEHOLDER_MAP[matches.length]) {
      let idx = -1;
      const replaced = withPlaceholders.replace(/#/gm, () => {
        idx += 1;
        return replacements.includes(idx) ? matches[idx].rollStr : "#";
      });

      yield {
        stat: replaced,
        values: matches.filter((_, idx) => !replacements.includes(idx)) as Array<
          Pick<(typeof matches)[number], "roll" | "bounds" | "decimal">
        >,
      };
    }
  }

  // fallback to exact stat text, without any placeholders
  // N # -> max 0 #
  yield { stat, values: [] };
}
