/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";
import { ItemCategory } from "./meta";
import { ItemRarity } from "./parsed-item";
import { ParserState, err, ok } from "./parser-types";
import { isItemMissingItemClass, markupConditionParser } from "./item-text-sections";

/** Detects non-EN clipboard text to give a precise "EN client only" error. */
const LANGUAGE_DETECTOR = [
  { displayLang: "Русский", rarityLine: "Редкость: " },
  { displayLang: "Français", rarityLine: "Rareté: " },
  { displayLang: "Deutsch", rarityLine: "Seltenheit: " },
  { displayLang: "Português (Brasil)", rarityLine: "Raridade: " },
  { displayLang: "Español", rarityLine: "Rareza: " },
  { displayLang: "한국어", rarityLine: "아이템 희귀도: " },
  { displayLang: "正體中文", rarityLine: "稀有度: " },
  { displayLang: "日本語", rarityLine: "レアリティ: " },
];

export function parseNamePlate(section: string[]) {
  let line = section.shift();

  if (!line?.startsWith(_$.ITEM_CLASS)) {
    // Copied without the "Item Class:" line: section starts at "Rarity:".
    if (!(line && section.unshift(line) && isItemMissingItemClass(section))) {
      // figure out if this was an issue with wrong language, or a bug
      const langFound = LANGUAGE_DETECTOR.find(({ rarityLine }) =>
        section[1]?.startsWith(rarityLine),
      );
      if (langFound) {
        return err(`item.wrong_language|${langFound.displayLang}|English`);
      }

      return err("item.parse_error");
    }
  }

  line = section.shift();
  let rarityText: string | undefined;
  if (line?.startsWith(_$.RARITY)) {
    rarityText = line.slice(_$.RARITY.length);
    line = section.shift();
  }

  let name: string;
  if (line != null) {
    name = markupConditionParser(line);
  } else {
    return err("item.parse_error");
  }

  line = section.shift();
  const baseType = line && markupConditionParser(line);

  const item: ParserState = {
    rarity: undefined,
    category: undefined,
    name,
    baseType,
    isUnidentified: false,
    isCorrupted: false,
    newMods: [],
    statsByType: [],
    unknownModifiers: [],
    influences: [],
    info: undefined!,
    infoVariants: undefined!,
    rawText: undefined!,
  };

  switch (rarityText) {
    case _$.RARITY_CURRENCY:
      item.category = ItemCategory.Currency;
      break;
    case _$.RARITY_DIVCARD:
      item.category = ItemCategory.DivinationCard;
      break;
    case _$.RARITY_GEM:
      item.category = ItemCategory.Gem;
      break;
    case _$.RARITY_NORMAL:
    case _$.RARITY_QUEST:
      item.rarity = ItemRarity.Normal;
      break;
    case _$.RARITY_MAGIC:
      item.rarity = ItemRarity.Magic;
      break;
    case _$.RARITY_RARE:
      item.rarity = ItemRarity.Rare;
      break;
    case _$.RARITY_UNIQUE:
      item.rarity = ItemRarity.Unique;
      break;
  }

  // Copies without "Item Class:" (reward windows, gem panel) get their category from the
  // rarity line ("Rarity: Gem" above) or from the base-type lookup later, like normal copies.
  return ok(item);
}
