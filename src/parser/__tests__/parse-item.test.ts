/**
 * Fixture-driven parser tests. Fixtures in ../__fixtures__ are real in-game
 * item copies taken from Exiled Exchange 2 specs (see __fixtures__/README.md);
 * expectations mirror EE2's own `TestItem` expectations.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { ItemCategory, ItemRarity, parseItem, type ParsedItem } from "..";
import { fixture, fixtureNames, loadTestGameData } from "./test-helpers";

beforeAll(loadTestGameData);

function parseOk(name: string): ParsedItem {
  const r = parseItem(fixture(name));
  if (!r.ok) throw new Error(`${name}: ${r.error.code} ${r.error.message}`);
  return r.value;
}

/** Compact, stable view of a parse result for snapshots. */
function summarize(item: ParsedItem) {
  return {
    rarity: item.rarity,
    category: item.category,
    ref: item.info.refName,
    itemLevel: item.itemLevel,
    quality: item.quality,
    corrupted: item.isCorrupted,
    unidentified: item.isUnidentified,
    advanced: item.hasAdvancedInfo,
    mods: item.newMods.map((m) => [m.info.type, m.stats.map((s) => s.stat.ref)]),
    unknown: item.unknownModifiers.map((m) => m.text),
  };
}

// name -> [rarity, category, refName]; mirrors EE2 specs/Parser/items.ts
const EXPECTED: Record<string, [ItemRarity | undefined, ItemCategory, string]> = {
  "normal-item": [ItemRarity.Normal, ItemCategory.Helmet, "Divine Crown"],
  "magic-item": [ItemRarity.Magic, ItemCategory.TwoHandedMace, "Temple Maul"],
  "rare-item": [ItemRarity.Rare, ItemCategory.Bow, "Rider Bow"],
  "unique-item": [ItemRarity.Unique, ItemCategory.Focus, "The Eternal Spark"],
  "rare-with-implicit": [ItemRarity.Rare, ItemCategory.Ring, "Prismatic Ring"],
  "wand-rare-item": [ItemRarity.Rare, ItemCategory.Wand, "Withered Wand"],
  "normal-shield": [ItemRarity.Normal, ItemCategory.Targe, "Polished Targe"],
  "two-implicit-item": [ItemRarity.Rare, ItemCategory.Belt, "Ornate Belt"],
  "rare-map": [ItemRarity.Rare, ItemCategory.Map, "Waystone (Tier 14)"],
  "fractured-item": [ItemRarity.Rare, ItemCategory.Bow, "Obliterator Bow"],
  "charm-quality": [ItemRarity.Magic, ItemCategory.Charm, "Silver Charm"],
  "unidentified-base": [ItemRarity.Rare, ItemCategory.Wand, "Volatile Wand"],
  "uncut-skill-gem": [undefined, ItemCategory.Currency, "Uncut Skill Gem (Level 19)"],
  "meta-skill-gem": [undefined, ItemCategory.Gem, "Projected Mirage"],
};

describe("parseItem: fixtures", () => {
  it("has the EE2 fixture set", () => {
    expect(fixtureNames().length).toBeGreaterThanOrEqual(12);
  });

  it.each(Object.entries(EXPECTED))(
    "%s -> rarity/category/base",
    (name, [rarity, category, ref]) => {
      const item = parseOk(name);
      expect(item.rarity).toBe(rarity);
      expect(item.category).toBe(category);
      expect(item.info.refName).toBe(ref);
    },
  );

  it.each(fixtureNames().filter((n) => n !== "two-line-one-implicit-item"))(
    "%s snapshot",
    (name) => {
      expect(summarize(parseOk(name))).toMatchSnapshot();
    },
  );

  it("tablet base absent from bundled data -> item.unknown (not a throw)", () => {
    const r = parseItem(fixture("two-line-one-implicit-item"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("item.unknown");
  });
});

describe("parseItem: properties", () => {
  it("bow dps components (rare-item)", () => {
    const item = parseOk("rare-item");
    expect(item.weaponPHYSICAL).toBe(48.5);
    expect(item.weaponELEMENTAL).toBe(31.5 + 11 + 43.5);
    expect(item.weaponFIRE).toBe(31.5);
    expect(item.weaponCOLD).toBe(11);
    expect(item.weaponLIGHTNING).toBe(43.5);
    expect(item.weaponAS).toBe(1.2);
    expect(item.weaponCRIT).toBe(5);
    expect(item.itemLevel).toBe(80);
    expect(item.requires).toEqual({ level: 51, str: 0, dex: 103, int: 0 });
  });

  it("armour props + quality (normal-item)", () => {
    const item = parseOk("normal-item");
    expect(item.armourAR).toBe(174);
    expect(item.armourES).toBe(60);
    expect(item.quality).toBe(9);
    expect(item.requires).toEqual({ level: 75, str: 67, dex: 0, int: 67 });
  });

  it("magic weapon (magic-item)", () => {
    const item = parseOk("magic-item");
    expect(item.weaponPHYSICAL).toBe(53.5);
    expect(item.weaponELEMENTAL).toBe(25.5);
    expect(item.newMods).toHaveLength(2);
  });

  it("spirit weapon (spectre-inc-spirit)", () => {
    expect(parseOk("spectre-inc-spirit").weaponSPIRIT).toBeGreaterThan(0);
  });

  it("charm quality", () => {
    expect(parseOk("charm-quality").quality).toBe(14);
  });

  it("fractured item flags + rune sockets", () => {
    const item = parseOk("fractured-item");
    expect(item.isFractured).toBe(true);
    expect(item.quality).toBe(25);
    expect(item.weaponPHYSICAL).toBe(543); // (381+705)/2
    expect(item.augmentSockets?.current).toBe(2);
    expect(item.augmentSockets?.normal).toBe(2);
  });

  it("three augments on a bow (bow-three-augments)", () => {
    const item = parseOk("bow-three-augments");
    expect(item.augmentSockets?.current).toBe(3);
    expect(item.augmentSockets?.augments.filter(Boolean)).toHaveLength(3);
  });

  it("waystone props (rare-map)", () => {
    const item = parseOk("rare-map");
    expect(item.mapTier).toBe(14);
    expect(item.mapRevives).toBe(2);
    expect(item.mapPackSize).toBe(34);
    expect(item.mapRareMonsters).toBe(28);
    expect(item.mapDropChance).toBe(75);
  });

  it("unidentified base + tier", () => {
    expect(parseOk("unidentified-base").isUnidentified).toBe(true);
    const tier = parseOk("unidentified-tier");
    expect(tier.isUnidentified).toBe(true);
    expect(tier.unidentifiedTier).toBe(4);
  });

  it("corrupted flag", () => {
    expect(parseOk("bow-three-augments").isCorrupted).toBe(true);
    expect(parseOk("item-all-the-modifier-types").isCorrupted).toBe(true);
    expect(parseOk("rare-item").isCorrupted).toBe(false);
  });

  it("uncut gems resolve as currency by name", () => {
    expect(parseOk("uncut-skill-gem").category).toBe(ItemCategory.Currency);
    expect(parseOk("uncut-spirit-gem").info.refName).toContain("Uncut Spirit Gem");
  });

  it("unrecognized mod lines are kept, not dropped (rare-map)", () => {
    const item = parseOk("rare-map");
    expect(item.unknownModifiers.map((m) => m.text)).toContain(
      "+26(26-30)% to Monster Critical Damage Bonus",
    );
  });
});

describe("parseItem: Ctrl+C vs Ctrl+Alt+C", () => {
  it("flags advanced-info text", () => {
    expect(parseOk("rare-item").hasAdvancedInfo).toBe(true);
  });

  it("plain Ctrl+C text (advanced header lines + roll ranges stripped) parses with flag off", () => {
    // Derived from a real Ctrl+Alt+C copy: drop `{ ... }` lines and `(min-max)`
    // ranges, which is exactly what plain Ctrl+C omits.
    const plain = fixture("rare-item")
      .split("\n")
      .filter((l) => !/^\{ .* \}$/.test(l))
      .map((l) => l.replace(/\(\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, ""))
      .join("\n");
    const r = parseItem(plain);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value.hasAdvancedInfo).toBe(false);
      expect(r.value.category).toBe(ItemCategory.Bow);
      expect(r.value.weaponAS).toBe(1.2);
    }
  });
});

describe("parseItem: error boundary", () => {
  const FRENCH =
    "Classe d'objet: Arcs\nRareté: Rare\nTest Nom\nArc Long\n--------\nNiveau d'objet: 80\n";
  it("non-EN clipboard -> item.wrong_language", () => {
    const r = parseItem(FRENCH);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("item.wrong_language");
  });

  it.each([
    ["empty", "", "item.empty"],
    ["whitespace", "   \n ", "item.empty"],
    ["too long", "A".repeat(20_000), "item.too_long"],
    ["garbage", "hello world", "item.parse_error"],
    ["truncated", "Item Class: Bows\nRarity: Rare\n", "item.parse_error"],
  ])("%s -> %s code, never throws", (_label, text, code) => {
    const r = parseItem(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe(code);
  });

  it("unknown base -> item.unknown", () => {
    const r = parseItem(
      "Item Class: Bows\nRarity: Normal\nZzz Nonexistent Bow\n--------\nItem Level: 1\n",
    );
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe("item.unknown");
  });

  it("random binary-ish input does not throw", () => {
    for (let i = 0; i < 50; i++) {
      const junk = Array.from({ length: 200 }, () =>
        String.fromCharCode(Math.floor(Math.random() * 512)),
      ).join("");
      expect(() => parseItem(junk)).not.toThrow();
    }
  });
});

describe("parseItem: copies without the Item Class line", () => {
  // Some in-game panels (reward windows, gem panel) start the copy at "Rarity:".
  it.each(["rare-item", "magic-item", "normal-shield", "unique-item", "uncut-skill-gem"])(
    "%s parses the same",
    (name) => {
      const full = parseOk(name);
      const stripped = parseItem(fixture(name).replace(/^Item Class: [^\n]*\r?\n/, ""));
      if (!stripped.ok) throw new Error(`${stripped.error.code} ${stripped.error.message}`);
      expect(summarize(stripped.value)).toEqual(summarize(full));
    },
  );
});
