/**
 * Public parser API. `parseItem` never throws: all failures become a
 * `ParseError`. Input is untrusted clipboard text (capped, regex-only, no eval).
 */
import { parseClipboard } from "./parser-pipeline";
import type { ParsedItem } from "./parsed-item";

export type { ParsedItem } from "./parsed-item";
export { ItemRarity, ItemInfluence, itemIsModifiable } from "./parsed-item";
export { ItemCategory } from "./meta";

/** Max accepted clipboard length (chars); real items are well under 8KB. */
export const MAX_ITEM_TEXT_LENGTH = 16 * 1024;

export type ParseErrorCode =
  "item.empty" | "item.too_long" | "item.wrong_language" | "item.unknown" | "item.parse_error";

export interface ParseError {
  code: ParseErrorCode;
  /** Human-readable detail (e.g. detected language for `item.wrong_language`). */
  message: string;
}

export type ParseResult = { ok: true; value: ParsedItem } | { ok: false; error: ParseError };

function toParseError(raw: string): ParseError {
  if (raw.startsWith("item.wrong_language")) {
    const [, detected] = raw.split("|");
    return {
      code: "item.wrong_language",
      message: `EN client only (detected ${detected ?? "other language"})`,
    };
  }
  if (raw === "item.unknown") {
    return { code: "item.unknown", message: "Item not found in game data" };
  }
  return { code: "item.parse_error", message: "Unrecognized item text" };
}

/** Requires game data to be loaded (`initGameData`). */
export function parseItem(text: string): ParseResult {
  if (typeof text !== "string" || !text.trim()) {
    return { ok: false, error: { code: "item.empty", message: "Empty text" } };
  }
  if (text.length > MAX_ITEM_TEXT_LENGTH) {
    return {
      ok: false,
      error: { code: "item.too_long", message: "Clipboard text too long" },
    };
  }
  try {
    const result = parseClipboard(text);
    if (result.ok) return { ok: true, value: result.value };
    return { ok: false, error: toParseError(result.error) };
  } catch (e) {
    return {
      ok: false,
      error: {
        code: "item.parse_error",
        message: e instanceof Error ? e.message : "Parse failure",
      },
    };
  }
}
