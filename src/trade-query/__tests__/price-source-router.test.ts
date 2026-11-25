import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { ItemCategory, ItemRarity, parseItem, type ParsedItem } from "../../parser";
import { fixture, loadTestGameData } from "../../parser/__tests__/test-helpers";
import { routePriceSource } from "..";
import { BASE_AGGREGATOR_KEYS } from "../price-overview-key-refiner";

beforeAll(loadTestGameData);

const route = (name: string) => {
  const r = parseItem(fixture(name));
  if (!r.ok) throw new Error(name);
  return routePriceSource(r.value);
};

describe("routePriceSource: real fixtures", () => {
  it.each([
    ["uncut-skill-gem", "aggregator", "UncutGem"],
    ["uncut-support-gem", "aggregator", "UncutGem"],
    ["meta-skill-gem", "aggregator", "Gem"],
    ["unique-item", "both", "Unique"], // rolled mods -> aggregator + trade
    ["rare-item", "trade", "Bow"],
    ["magic-item", "trade", "Two Hand Mace"],
    ["rare-map", "trade", "Map"],
    ["normal-item", "trade", "Helmet"],
    ["rare-with-implicit", "trade", "Ring"],
    ["unidentified-tier", "trade", "Ring"],
  ])("%s -> %s (%s)", (name, source, key) => {
    const r = route(name);
    expect(r.source).toBe(source);
    expect(r.categoryKey).toBe(key);
    expect(r.lookupName.length).toBeGreaterThan(0);
  });
});

describe("routePriceSource: category table", () => {
  const stub = (category: string, rarity?: ItemRarity, refName = "Thing") =>
    ({
      category,
      rarity,
      isUnidentified: false,
      statsByType: [],
      info: { refName, craftable: { category } },
    }) as unknown as ParsedItem;

  it("covers every ItemCategory with a valid decision, never throws", () => {
    for (const category of Object.values(ItemCategory)) {
      for (const rarity of [undefined, ...Object.values(ItemRarity)]) {
        const r = routePriceSource(stub(category, rarity));
        expect(["aggregator", "trade", "both"]).toContain(r.source);
        expect(r.categoryKey).toBeTypeOf("string");
      }
    }
  });

  it("rare/magic gear and jewels always go to trade", () => {
    for (const category of [ItemCategory.Jewel, ItemCategory.Ring, ItemCategory.Map]) {
      for (const rarity of [ItemRarity.Rare, ItemRarity.Magic]) {
        expect(routePriceSource(stub(category, rarity)).source).toBe("trade");
      }
    }
  });

  it("soul cores / runes / omens / fragments / currency -> aggregator keys", () => {
    expect(
      routePriceSource(stub("SoulCore", ItemRarity.Normal, "Soul Core of Tacati")),
    ).toMatchObject({
      source: "aggregator",
      categoryKey: "SoulCore",
    });
    expect(
      routePriceSource(stub("SoulCore", ItemRarity.Normal, "Greater Iron Rune")),
    ).toMatchObject({
      source: "aggregator",
      categoryKey: "Rune",
    });
    expect(routePriceSource(stub("Omen", undefined)).categoryKey).toBe("Omen");
    expect(routePriceSource(stub("MapFragment", undefined)).categoryKey).toBe("Fragment");
    expect(routePriceSource(stub("Currency", undefined)).categoryKey).toBe("Currency");
  });

  it("unidentified unique cannot be priced by name -> trade", () => {
    const item = stub("Ring", ItemRarity.Unique);
    (item as { isUnidentified: boolean }).isUnidentified = true;
    expect(routePriceSource(item).source).toBe("trade");
  });
});

describe("routePriceSource: sub-overview keys (essence, delirium, abyss, expedition, breach, idol)", () => {
  const stub = (category: string, refName: string) =>
    ({
      category,
      rarity: undefined,
      isUnidentified: false,
      statsByType: [],
      info: { refName, craftable: { category } },
    }) as unknown as ParsedItem;

  it.each([
    ["Currency", "Essence of Abrasion", "Essence"],
    ["Currency", "Essence of the Breach", "Essence"],
    ["Currency", "Greater Essence of Haste", "Essence"],
    ["Currency", "Liquid Despair", "Delirium"],
    ["Currency", "Ancient Potent Liquid Contempt", "Delirium"],
    ["Currency", "Ancient Jawbone", "Abyss"],
    ["Currency", "Gnawed Collarbone", "Abyss"],
    ["Currency", "Perfect Flux", "Expedition"],
    ["Omen", "Aldur's Saga", "Expedition"],
    ["Omen", "Omen of Light", "Omen"],
    ["SoulCore", "Tecrod's Gaze", "Abyss"],
    ["Currency", "Simulacrum Splinter", "Fragment"],
    ["PinnacleKey", "Origin Core", "Fragment"],
    ["Currency", "Liquid Verisium", "Currency"],
    ["Currency", "Petition Splinter", "Currency"],
    ["Currency", "Black Scythe Artifact", "Currency"],
    ["Currency", "Breach Splinter", "Breach"],
    ["Currency", "Flesh Catalyst", "Breach"],
    ["Breachstone", "Breachstone", "Breach"],
    ["SoulCore", "Bear Idol", "Idol"],
    ["SoulCore", "Adept Rune", "Rune"],
    ["SoulCore", "Soul Core of Tacati", "SoulCore"],
    ["Currency", "Divine Orb", "Currency"],
  ])("%s / %s -> %s", (category, name, key) => {
    expect(routePriceSource(stub(category, name))).toMatchObject({
      source: "aggregator",
      categoryKey: key,
    });
  });

  it("gem and unique stay on the no-aggregator keys (known, by design)", () => {
    expect(routePriceSource(stub(ItemCategory.Gem, "Fireball"))).toMatchObject({
      categoryKey: "Gem",
    });
  });

  it("routes every live poe.ninja overview item (Currency-ish categories) to its own overview", () => {
    const overviewOf: Record<string, string> = {
      Currency: "Currency",
      Fragment: "Fragments",
      Essence: "Essences",
      Breach: "Breach",
      Delirium: "Delirium",
      Abyss: "Abyss",
      Expedition: "Expedition",
      Omen: "Ritual",
    };
    const cats = new Map<string, Set<string>>();
    const ndjson = readFileSync(join(__dirname, "../../../public/data/en/items.ndjson"), "utf8");
    for (const line of ndjson.split("\n").filter(Boolean)) {
      const o = JSON.parse(line) as {
        namespace: string;
        refName: string;
        craftable?: { category: string };
      };
      if (o.namespace !== "ITEM" || !o.craftable || o.craftable.category === "QuestItem") continue;
      (cats.get(o.refName) ?? cats.set(o.refName, new Set()).get(o.refName)!).add(
        o.craftable.category,
      );
    }
    const fixture = JSON.parse(
      readFileSync(join(__dirname, "fixtures/poe-ninja-overview-names.json"), "utf8"),
    ) as { types: Record<string, string[]> };
    let checked = 0;
    for (const [type, names] of Object.entries(fixture.types)) {
      for (const name of names) {
        for (const category of cats.get(name) ?? []) {
          // Expedition logbooks / map fragments etc. use other price paths; only assert routed ones
          const r = routePriceSource(stub(category, name));
          if (r.source !== "aggregator") continue;
          expect(overviewOf[r.categoryKey] ?? r.categoryKey, `${name} (${category})`).toBe(type);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(100);
  });

  it("every emitted aggregator key is understood by the Rust overview map", () => {
    const rust = readFileSync(
      join(__dirname, "../../../src-tauri/src/price/overview_category_map.rs"),
      "utf8",
    );
    const arms = rust.slice(rust.indexOf("match"), rust.indexOf("_ =>"));
    const known = new Set([...arms.matchAll(/"([^"]+)"/g)].map((m) => m[1]!.toLowerCase()));
    const emitted = [
      ...Object.values(BASE_AGGREGATOR_KEYS),
      "Essence",
      "Delirium",
      "Abyss",
      "Expedition",
      "Breach",
      "Idol",
      "Rune",
    ];
    for (const key of emitted) expect(known.has(key.toLowerCase()), key).toBe(true);
  });
});
