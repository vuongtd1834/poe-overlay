/**
 * Ported from Exiled Exchange 2 (MIT, (c) Alexander Drozdov) renderer/src/parser/Parser.ts.
 * See NOTICE. Vue/app-config coupling removed; EN client only.
 */
import { CLIENT_STRINGS as _$, ITEM_BY_REF } from "../assets/data";
import { ModifierType } from "./modifiers";
import { ItemCategory } from "./meta";
import { ParsedItem } from "./parsed-item";

export function parseMap(section: string[], item: ParsedItem) {
  if (section[0].startsWith(_$.MAP_TIER)) {
    item.mapTier = Number(section[0].slice(_$.MAP_TIER.length));
    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseWaystone(section: string[], item: ParsedItem) {
  if (section[0].startsWith(_$.WAYSTONE_REVIVES) && item.info.map?.tier) {
    // we are a map now
    item.mapTier = item.info.map.tier;

    for (const line of section) {
      if (line.startsWith(_$.WAYSTONE_REVIVES)) {
        item.mapRevives = parseInt(line.slice(_$.WAYSTONE_REVIVES.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_PACK_SIZE)) {
        item.mapPackSize = parseInt(line.slice(_$.WAYSTONE_PACK_SIZE.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_MAGIC_MONSTERS)) {
        item.mapMagicMonsters = parseInt(line.slice(_$.WAYSTONE_MAGIC_MONSTERS.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_RARE_MONSTERS)) {
        item.mapRareMonsters = parseInt(line.slice(_$.WAYSTONE_RARE_MONSTERS.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_DROP_CHANCE)) {
        item.mapDropChance = parseInt(line.slice(_$.WAYSTONE_DROP_CHANCE.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_RARITY)) {
        item.mapItemRarity = parseInt(line.slice(_$.WAYSTONE_RARITY.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_MONSTER_RARITY)) {
        item.mapMonsterRarity = parseInt(line.slice(_$.WAYSTONE_MONSTER_RARITY.length), 10);
        continue;
      }

      if (line.startsWith(_$.WAYSTONE_EFFECTIVENESS)) {
        item.mapEffectiveness = parseInt(line.slice(_$.WAYSTONE_EFFECTIVENESS.length), 10);
        continue;
      }
    }

    return "SECTION_PARSED";
  }
  return "SECTION_SKIPPED";
}

export function parseBlightedMap(item: ParsedItem) {
  if (item.category !== ItemCategory.Map) return;

  const calc = item.statsByType.find(
    (calc) =>
      calc.type === ModifierType.Implicit &&
      calc.stat.ref.startsWith("Area is infested with Fungal Growths"),
  );
  if (calc !== undefined) {
    if (calc.sources[0].contributes!.value === 9) {
      item.mapBlighted = "Blight-ravaged";
      item.info.icon = ITEM_BY_REF("ITEM", "Blight-ravaged Map")![0].icon;
    } else {
      item.mapBlighted = "Blighted";
      item.info.icon = ITEM_BY_REF("ITEM", "Blighted Map")![0].icon;
    }
  }
}
