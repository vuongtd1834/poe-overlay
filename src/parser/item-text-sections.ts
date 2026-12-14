/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$ } from "../assets/data";

export function itemTextToSections(text: string) {
  // 1.0 copies gem icons as zero-width spaces; they would break name/stat matching.
  text = text.replaceAll("\u200b", "");
  const lines = text.split(/\r?\n/);
  if (lines[lines.length - 1] === "") {
    lines.pop();
  }

  const sections: string[][] = [[]];
  lines.reduce((section, line) => {
    if (line !== "--------") {
      section.push(line);
      return section;
    } else {
      const section: string[] = [];
      sections.push(section);
      return section;
    }
  }, sections[0]);
  return sections.filter((section) => section.length);
}

export function markupConditionParser(text: string) {
  // ignores state set by <<set:__>>
  // always evaluates first condition to true <if:__>{...}
  // full markup: https://gist.github.com/SnosMe/151549b532df8ea08025a76ae2920ca4

  text = text.replace(/<<set:.+?>>/g, "");
  text = text.replace(/<(if:.+?|elif:.+?|else)>{(.+?)}/g, (_, type: string, body: string) => {
    return type.startsWith("if:") ? body : "";
  });

  return text;
}

export function isItemMissingItemClass(section: string[]): boolean {
  if (section.length > 3 || section.length < 2) return false;
  return section[0].startsWith(_$.RARITY) && section[1] !== undefined;
}
