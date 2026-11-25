/** Unit tests ported from EE2 specs/web/price-check/filters (create-item/stat-filters). */
import { describe, expect, it } from "vitest";
import { ItemCategory, ItemRarity, type ParsedItem } from "../../parser";
import { createVirtualItem } from "../../parser/parsed-item";
import { createItemFilters, type ItemFilterOptions } from "../create-item-filters";
import {
  areaLevelByAscendancyPoints,
  ascendancyPointsByAreaLevel,
} from "../create-special-item-filters";
import { itemMaxModifiersBySlot } from "../empty-modifier-filter";
import type { StatFilterRoll } from "../filter-interfaces";

function testItem(extra: Partial<ParsedItem> = {}): ParsedItem {
  return {
    ...createVirtualItem({} as unknown as ParsedItem),
    isUnidentified: false,
    info: {
      refName: "test",
      namespace: "ITEM",
      craftable: { category: ItemCategory.Unknown },
      name: "",
      icon: "",
      tags: [],
    },
    ...extra,
  };
}

const OPTS: ItemFilterOptions = {
  league: "Standard",
  currency: undefined,
  listingType: undefined,
  collapseListings: "api",
  activateStockFilter: false,
  exact: false,
};

describe("unidentified item filters", () => {
  it("no unid filter if identified", () => {
    expect(createItemFilters(testItem(), OPTS).unidentified).toBeUndefined();
  });

  it("unid filter if unidentified, none for tier", () => {
    const res = createItemFilters(testItem({ isUnidentified: true }), OPTS);
    expect(res.unidentified).toBeTruthy();
    expect(res.unidentifiedTier).toBeUndefined();
  });

  it("unid tier filter if tiered", () => {
    const res = createItemFilters(testItem({ isUnidentified: true, unidentifiedTier: 4 }), OPTS);
    expect(res.unidentified).toBeUndefined();
    expect(res.unidentifiedTier!.value).toBe(4);
  });

  it.each([
    [ItemRarity.Magic, true],
    [ItemRarity.Rare, true],
    [ItemRarity.Unique, false],
  ])("unid filter enabled by default only on uniques (%s)", (rarity, disabled) => {
    const res = createItemFilters(testItem({ isUnidentified: true, rarity }), OPTS);
    expect(res.unidentified?.disabled).toBe(disabled);
  });

  it.each([
    [2, true],
    [3, true],
    [4, true],
    [5, false],
  ])("unid tier %i disabled=%s (enabled only from T5)", (tier, disabled) => {
    const res = createItemFilters(testItem({ isUnidentified: true, unidentifiedTier: tier }), OPTS);
    expect(res.unidentifiedTier!.value).toBe(tier);
    expect(res.unidentifiedTier!.disabled).toBe(disabled);
  });
});

describe("ascendancy points <-> area level", () => {
  it.each([
    ["Inscribed Ultimatum", 1, 1],
    ["Inscribed Ultimatum", 55, 1],
    ["Inscribed Ultimatum", 70, 2],
    ["Inscribed Ultimatum", 78, 3],
    ["Inscribed Ultimatum", 100, 3],
    ["Djinn Barya", 42, 1],
    ["Djinn Barya", 48, 2],
    ["Djinn Barya", 70, 3],
    ["Djinn Barya", 78, 4],
    ["Djinn Barya", 100, 4],
  ])("%s area level %d -> %d points", (refName, level, expected) => {
    expect(ascendancyPointsByAreaLevel(refName, level)).toBe(expected);
  });

  it.each([
    ["Inscribed Ultimatum", 0, 1],
    ["Inscribed Ultimatum", 2, 60],
    ["Inscribed Ultimatum", 4, 75],
    ["Djinn Barya", 2, 45],
    ["Djinn Barya", 3, 60],
    ["Djinn Barya", 5, 75],
  ])("%s %d points -> area level %d", (refName, points, expected) => {
    expect(areaLevelByAscendancyPoints(refName, points)).toBe(expected);
  });
});

describe("itemMaxModifiersBySlot", () => {
  const stat = (ref: string, roll: number) => ({
    statRef: ref,
    roll: { value: roll } as unknown as StatFilterRoll,
  });
  const item = (rarity: ItemRarity) => testItem({ rarity });

  it.each([
    [ItemRarity.Normal, 0],
    [ItemRarity.Magic, 1],
    [ItemRarity.Rare, 3],
  ])("base for %s", (rarity, base) => {
    expect(itemMaxModifiersBySlot(item(rarity), [])).toEqual([base * 2, base, base]);
  });

  it.each([
    [ItemRarity.Magic, [["# Suffix Modifier allowed", 2]], 1, 3],
    [ItemRarity.Magic, [["# Prefix Modifier allowed", -1]], 0, 1],
    [ItemRarity.Rare, [["# Suffix Modifier allowed", -3]], 3, 0],
    [ItemRarity.Rare, [["# Prefix Modifier allowed", 2]], 5, 3],
    [
      ItemRarity.Rare,
      [
        ["# Prefix Modifier allowed", 2],
        ["# Suffix Modifier allowed", -1],
      ],
      5,
      2,
    ],
    [
      ItemRarity.Rare,
      [
        ["# Suffix Modifier allowed", 2],
        ["# Suffix Modifier allowed", 2],
      ],
      3,
      7,
    ],
  ] as Array<[ItemRarity, Array<[string, number]>, number, number]>)(
    "%s with modifier-slot stats -> prefix %i suffix %i",
    (rarity, stats, prefix, suffix) => {
      expect(
        itemMaxModifiersBySlot(
          item(rarity),
          stats.map(([ref, roll]) => stat(ref, roll)),
        ),
      ).toEqual([prefix + suffix, prefix, suffix]);
    },
  );
});
