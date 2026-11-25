/**
 * Derived augment (rune / soul core / idol) + catalyst lookups built from the
 * item list. Ported from Exiled Exchange 2 (MIT) renderer/src/assets/data/
 * index.ts (`loadUltraLateItems`, `augmentsToLookup*`, `groupAugments`).
 */
import type {
  AugmentDataByAugment,
  AugmentDataByTradeId,
  AugmentGroup,
  BaseType,
  CatalystGroup,
  TranslationDict,
} from "./game-data-interfaces";

export function emptyAugmentGroup(): AugmentGroup<BaseType> {
  return {
    Rune: { Lesser: [], Normal: [], Greater: [], Perfect: [], Other: [] },
    Legacy: [],
    SoulCore: { Normal: [], Special: [] },
    Idol: [],
    Other: [],
  };
}

export function augmentsToLookup(augmentList: BaseType[]): AugmentDataByAugment {
  const out: AugmentDataByAugment = {};
  for (const augment of augmentList) {
    for (const s of augment.augment ?? []) {
      if (!s.tradeId) continue;
      (out[augment.refName] ??= []).push({
        augment: augment.name,
        refName: augment.refName,
        baseStat: s.string,
        values: s.values,
        id: s.tradeId[0],
        categories: s.categories,
        icon: augment.icon,
      });
    }
  }
  return out;
}

export function augmentsToLookupTradeId(augmentList: BaseType[]): AugmentDataByTradeId {
  const out: AugmentDataByTradeId = {};
  for (const augment of augmentList) {
    for (const s of augment.augment ?? []) {
      if (!s.tradeId) continue;
      (out[s.tradeId[0]] ??= []).push({
        refName: augment.refName,
        augment: augment.name,
        baseStat: s.string,
        values: s.values,
        id: s.tradeId[0],
        categories: s.categories,
        icon: augment.icon,
      });
    }
  }
  return out;
}

export function groupAugments(augmentList: BaseType[]): AugmentGroup<BaseType> {
  const grouped = emptyAugmentGroup();
  const normalRunes = new Set(
    augmentList
      .map((a) => a.refName)
      .filter((ref) => {
        if (!ref.includes("Rune")) return false;
        if (/^(Greater|Perfect|Lesser)/.test(ref)) return false;
        const split = ref.split(" ");
        return split.length === 2 && split[1] === "Rune";
      }),
  );

  for (const augment of augmentList) {
    const ref = augment.refName;
    if (ref.includes("Rune")) {
      const notFirst = ref.split(" ").slice(1).join(" ");
      if (normalRunes.has(notFirst) || normalRunes.has(ref)) {
        if (ref.startsWith("Greater")) grouped.Rune.Greater.push(augment);
        else if (ref.startsWith("Perfect")) grouped.Rune.Perfect.push(augment);
        else if (ref.startsWith("Lesser")) grouped.Rune.Lesser.push(augment);
        else grouped.Rune.Normal.push(augment);
      } else {
        grouped.Rune.Other.push(augment);
      }
    } else if (ref.startsWith("Legacy")) {
      grouped.Legacy.push(augment);
    } else if (ref.includes("Soul Core")) {
      if (ref.startsWith("Soul Core")) grouped.SoulCore.Normal.push(augment);
      else grouped.SoulCore.Special.push(augment);
    } else if (ref.includes("Thesis")) {
      grouped.SoulCore.Special.push(augment);
    } else if (ref.includes("Idol")) {
      grouped.Idol.push(augment);
    } else {
      grouped.Other.push(augment);
    }
  }
  return grouped;
}

export function buildCatalystTypes(items: BaseType[]): CatalystGroup<BaseType[]> {
  return {
    Normal: items.filter((i) => i.tags[0] === "catalyst"),
    Refined: items.filter((i) => i.tags[0] === "jewel_catalyst"),
  };
}

/** catalyst tag <-> client tag-name maps (EE2 `CATALYST_TO_TAG`/`TAG_TO_CATALYST`). */
export function buildCatalystTagMaps(cs: TranslationDict) {
  const toTag: Record<string, string[]> = {
    life_catalyst: [cs.LIFE_TAG],
    mana_catalyst: [cs.MANA_TAG],
    defences_catalyst: [cs.ARMOUR_TAG, cs.EVASION_TAG, cs.ENERGY_SHIELD_TAG],
    physical_catalyst: [cs.PHYSICAL_TAG],
    fire_catalyst: [cs.FIRE_TAG],
    cold_catalyst: [cs.COLD_TAG],
    lightning_catalyst: [cs.LIGHTNING_TAG],
    chaos_catalyst: [cs.CHAOS_TAG],
    attack_catalyst: [cs.ATTACK_TAG],
    caster_catalyst: [cs.CASTER_TAG],
    speed_catalyst: [cs.SPEED_TAG],
    attribute_catalyst: [cs.ATTRIBUTE_TAG],
    minion_catalyst: [cs.MINION_TAG],
  };
  const toCatalyst: Record<string, string> = {};
  for (const [catalyst, tags] of Object.entries(toTag)) {
    for (const tag of tags) toCatalyst[tag] = catalyst;
  }
  return { toTag, toCatalyst };
}
