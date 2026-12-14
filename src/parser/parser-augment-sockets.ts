/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { BaseType, CLIENT_STRINGS as _$ } from "../assets/data";
import { ModifierType } from "./modifiers";
import { GEM, ItemCategory } from "./meta";
import { EditorItem, ParsedItem, itemIsModifiable } from "./parsed-item";
import { buildEditorItems } from "./augment-builder";
import { combinations } from "./parser-utils";
import { determineAugments } from "./augment-detection";

export function parseAugmentSockets(section: string[], item: ParsedItem) {
  const categoryMax = getMaxSockets(item);

  if (!categoryMax) return "PARSER_SKIPPED";

  if (section[0].startsWith(_$.SOCKETS)) {
    const sockets = section[0].slice(_$.SOCKETS.length).trimEnd();
    const current = sockets.split("S").length - 1;
    if (!itemIsModifiable(item)) {
      item.augmentSockets = {
        empty: 0,
        current,
        normal: categoryMax,
        augments: Array(current).fill(null),
      };
    } else {
      item.augmentSockets = {
        empty: 0,
        current,
        normal: categoryMax,
        augments: Array(categoryMax > current ? categoryMax : current).fill(null),
      };
    }

    return "SECTION_PARSED";
  }
  // don't have any....possibly "yet"....
  if (categoryMax && itemIsModifiable(item)) {
    item.augmentSockets = {
      empty: categoryMax,
      current: 0,
      normal: categoryMax,
      augments: Array(categoryMax).fill(null),
    };
  }
  return "SECTION_SKIPPED";
}

export function parseSockets(section: string[], item: ParsedItem) {
  if (item.category && GEM.has(item.category) && section[0].startsWith(_$.SOCKETS)) {
    let sockets = section[0].slice(_$.SOCKETS.length).trimEnd();
    sockets = sockets.replace(/[^ -]/g, "#");

    item.gemSockets = {
      number: sockets.split("#").length - 1,
      white: sockets.split("W").length - 1,
      linked: undefined,
    };

    if (sockets === "#-#-#-#-#-#") {
      item.gemSockets.linked = 6;
    } else if (sockets === "# #-#-#-#-#" || sockets === "#-#-#-#-# #" || sockets === "#-#-#-#-#") {
      item.gemSockets.linked = 5;
    }
    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function applyAugmentSockets(item: ParsedItem) {
  // If we have any augment sockets
  if (item.augmentSockets) {
    // Count current mods that are of type Augment
    const augmentMods = item.newMods.filter((mod) => mod.info.type === ModifierType.Augment);
    const augmentStats = item.statsByType
      .filter((calc) => calc.type === ModifierType.Augment)
      .filter((calc) => !calc.stat.ref.startsWith("Bonded"));

    let statCombinations = combinations(augmentStats)
      .filter((f) => f.length)
      .toSorted((a, b) => b.length - a.length);
    const augs: BaseType[][] = [];
    for (let i = 0; i < statCombinations.length;) {
      const foundAugs = determineAugments(augmentMods[0], statCombinations[i]);
      if (foundAugs.length) {
        augs.push(foundAugs);
        for (const combStat of statCombinations[i]) {
          // drop any that we use here
          statCombinations = statCombinations.filter(
            (f) => f.find((s) => s === combStat) === undefined,
          );
        }
        i = 0;
        continue;
      }
      i++;
    }

    const augments: Array<EditorItem | null> = augs
      .map((augGroup) => {
        return buildEditorItems(augGroup, item.category ?? ItemCategory.Unknown, true);
      })
      .flat();

    if (augments.length < Math.max(item.augmentSockets.current, item.augmentSockets.normal)) {
      // have possible empty sockets

      const emptyAugments = item.isCorrupted
        ? item.augmentSockets.current - augments.length
        : Math.max(item.augmentSockets.current, item.augmentSockets.normal) - augments.length;
      for (let i = 0; i < emptyAugments; i++) {
        augments.push(null);
      }
    }

    // set all the stuff

    item.augmentSockets.empty = augments.filter((augment) => augment === null).length;
    item.augmentSockets.augments = augments;
  }
  // EE2 then auto-filled empty sockets from user-saved augments (an EE2 app
  // setting + UI store); intentionally not ported.
}

export function getMaxSockets(item: ParsedItem) {
  switch (item.info.refName) {
    case "Atziri's Splendour":
      return 6;

    case "Runeseeker's Call":
      return 5;

    case "Greymake":
    case "Morior Invictus":
    case "The Bringer of Rain":
      return 4;

    case "Serle's Grit":
      return 3;

    case "Darkness Enthroned":
    case "Mahuxotl's Machination":
      return 2;

    case "Grasping Ring":
    case "Corona Amulet":
    case "Stalking Belt":
      return 1;

    default:
    // fall through to below
  }

  const { category } = item;
  switch (category) {
    case ItemCategory.BodyArmour:
    case ItemCategory.TwoHandedAxe:
    case ItemCategory.TwoHandedMace:
    case ItemCategory.TwoHandedSword:
    case ItemCategory.Crossbow:
    case ItemCategory.Bow:
    case ItemCategory.Warstaff:
    case ItemCategory.Staff:
    case ItemCategory.Talisman:
      return 2;
    case ItemCategory.Helmet:
    case ItemCategory.Shield:
    case ItemCategory.Gloves:
    case ItemCategory.Boots:
    case ItemCategory.OneHandedAxe:
    case ItemCategory.OneHandedMace:
    case ItemCategory.OneHandedSword:
    case ItemCategory.Claw:
    case ItemCategory.Dagger:
    case ItemCategory.Focus:
    case ItemCategory.Spear:
    case ItemCategory.Flail:
    case ItemCategory.Wand:
    case ItemCategory.Buckler:
    case ItemCategory.Sceptre:
    case ItemCategory.Trap:
    case ItemCategory.Targe:
      return 1;
    default:
      return 0;
  }
}
