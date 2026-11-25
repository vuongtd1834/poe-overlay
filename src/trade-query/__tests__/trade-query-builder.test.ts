/** Query-builder tests on real EE2 fixtures (parsed with bundled data). */
import { describe, expect, it } from "vitest";
import { parseItem, type ParsedItem } from "../../parser";
import { fixture, fixtureNames, loadTestGameData } from "../../parser/__tests__/test-helpers";
import { buildTradeQuery, createDefaultPreset, routePriceSource, type FilterPreset } from "..";
import { stableStringify } from "../query-object-utils";

// top-level await: TRADE_FIXTURES below needs parsed items at collection time
await loadTestGameData();

const OPTS = { league: "Standard" };

function load(name: string): { item: ParsedItem; preset: FilterPreset } {
  const r = parseItem(fixture(name));
  if (!r.ok) throw new Error(`${name}: ${r.error.code}`);
  return { item: r.value, preset: createDefaultPreset(r.value, OPTS) };
}

const isProperty = (s: { tradeId: string[] }) => s.tradeId[0].startsWith("item.");

const pretty = (q: unknown) => JSON.stringify(JSON.parse(stableStringify(q)), null, 2);

// every parseable fixture that needs a trade search (rare/magic/waystone/base/unique rolled)
const TRADE_FIXTURES = fixtureNames().filter((n) => {
  const r = parseItem(fixture(n));
  return r.ok && routePriceSource(r.value).source !== "aggregator";
});

describe("buildTradeQuery: snapshots", () => {
  it("covers the trade fixtures", () => {
    expect(TRADE_FIXTURES.length).toBeGreaterThanOrEqual(10);
  });

  it.each(TRADE_FIXTURES)("%s", (name) => {
    const { item, preset } = load(name);
    expect(pretty(buildTradeQuery(item, preset))).toMatchSnapshot();
  });
});

describe("buildTradeQuery: behaviour", () => {
  it("is deterministic and canonicalizes key order", () => {
    const { item, preset } = load("rare-item");
    const a = buildTradeQuery(item, preset);
    const b = buildTradeQuery(item, createDefaultPreset(item, OPTS));
    expect(stableStringify(a)).toBe(stableStringify(b));
    expect(stableStringify({ b: 1, a: { d: 1, c: [2, { z: 1, y: 2 }] } })).toBe(
      '{"a":{"c":[2,{"y":2,"z":1}],"d":1},"b":1}',
    );
  });

  it("sorts by price asc, EE2 default status securable, relaxed category search", () => {
    const { item, preset } = load("rare-item");
    const q = buildTradeQuery(item, preset);
    expect(q.sort).toEqual({ price: "asc" });
    expect(q.query.status.option).toBe("securable");
    expect(q.query.filters.type_filters?.filters.category?.option).toBe("weapon.bow");
    expect(q.query.filters.type_filters?.filters.rarity?.option).toBe("nonunique");
    expect(q.query.type).toBeUndefined(); // relaxed category search, not base type
  });

  it("listing type + currency come from options", () => {
    const r = parseItem(fixture("rare-item"));
    if (!r.ok) throw new Error("parse");
    const preset = createDefaultPreset(r.value, {
      league: "Standard",
      listingType: "online",
      currency: "exalted",
    });
    const q = buildTradeQuery(r.value, preset);
    expect(q.query.status.option).toBe("online");
    expect(q.query.filters.trade_filters?.filters.price?.option).toBe("exalted");
  });

  it("unticked mods are excluded; ticking one adds it; unticking removes it", () => {
    const { item, preset } = load("rare-with-implicit");
    const ids = (p: FilterPreset) =>
      buildTradeQuery(item, p)
        .query.stats.flatMap((g) => g.filters)
        .map((f) => f.id);

    const unticked = preset.stats.find(
      (s) => s.disabled && s.tradeId.length === 1 && !s.hidden && !isProperty(s),
    )!;
    expect(ids(preset)).not.toContain(unticked.tradeId[0]);

    const ticked = {
      ...preset,
      stats: preset.stats.map((s) => (s === unticked ? { ...s, disabled: false } : s)),
    };
    expect(ids(ticked)).toContain(unticked.tradeId[0]);

    const allOff = { ...preset, stats: preset.stats.map((s) => ({ ...s, disabled: true })) };
    expect(ids(allOff)).toEqual([]);
  });

  it("default pre-ticks: top-tier rare explicits only, hidden ones never", () => {
    const { preset } = load("rare-item");
    const ticked = preset.stats.filter((s) => !s.disabled);
    expect(ticked.length).toBeGreaterThan(0);
    expect(ticked.every((s) => !s.hidden)).toBe(true);
    expect(preset.stats.some((s) => s.disabled)).toBe(true);
  });

  it("min/max edits are reflected; non-finite values are dropped", () => {
    const { item, preset } = load("rare-item");
    const target = preset.stats.find((s) => !s.disabled && s.roll && !isProperty(s))!;
    const edit = (min: unknown, max: unknown): FilterPreset => ({
      ...preset,
      stats: preset.stats.map((s) =>
        s === target ? { ...s, roll: { ...s.roll!, min: min as number, max: max as number } } : s,
      ),
    });
    const find = (p: FilterPreset) =>
      buildTradeQuery(item, p)
        .query.stats.flatMap((g) => g.filters)
        .find((f) => target.tradeId.includes(f.id))!;

    expect(find(edit(70, 100)).value).toEqual({ min: 70, max: 100 });
    expect(find(edit("", NaN)).value).toEqual({});
    expect(find(edit(Infinity, undefined)).value).toEqual({});
  });

  it("corrupted: non-corrupted item pins corrupted=false; corrupted item leaves it open unless exact", () => {
    const clean = load("rare-item");
    expect(
      buildTradeQuery(clean.item, clean.preset).query.filters.misc_filters?.filters.corrupted,
    ).toEqual({ option: "false" });

    const corrupted = load("bow-three-augments");
    expect(corrupted.item.isCorrupted).toBe(true);
    expect(
      buildTradeQuery(corrupted.item, corrupted.preset).query.filters.misc_filters?.filters
        .corrupted,
    ).toBeUndefined();

    const exact: FilterPreset = {
      ...corrupted.preset,
      filters: { ...corrupted.preset.filters, corrupted: { value: true, exact: true } },
    };
    expect(
      buildTradeQuery(corrupted.item, exact).query.filters.misc_filters?.filters.corrupted,
    ).toEqual({ option: "true" });
  });

  it("waystone: tier pinned, map category, mods hidden/off", () => {
    const { item, preset } = load("rare-map");
    const q = buildTradeQuery(item, preset);
    expect(q.query.filters.map_filters?.filters.map_tier).toEqual({ min: 14, max: 14 });
    expect(q.query.filters.type_filters?.filters.category?.option).toBe("map");
    expect(q.query.stats[0].filters).toEqual([]);
  });

  it("rune sockets above base count become a filter; disabling removes it", () => {
    const { item, preset } = load("bow-three-augments");
    expect(
      buildTradeQuery(item, preset).query.filters.equipment_filters?.filters.rune_sockets,
    ).toEqual({ min: 3 });
    const off: FilterPreset = {
      ...preset,
      filters: {
        ...preset.filters,
        augmentSockets: { ...preset.filters.augmentSockets!, disabled: true },
      },
    };
    expect(
      buildTradeQuery(item, off).query.filters.equipment_filters?.filters.rune_sockets,
    ).toBeUndefined();
  });

  it("normal base uses exact preset: normal rarity, ilvl, searches by base type", () => {
    const { item, preset } = load("normal-item");
    expect(preset.id).toBe("filters.preset_exact");
    const q = buildTradeQuery(item, preset);
    expect(q.query.type).toBe("Divine Crown");
    expect(q.query.filters.type_filters?.filters.rarity?.option).toBe("normal");
    expect(q.query.filters.type_filters?.filters.ilvl?.min).toBe(81);
  });

  it("unique searches by name + base type", () => {
    const { item, preset } = load("unique-item");
    const q = buildTradeQuery(item, preset);
    expect(q.query.name).toBe("The Eternal Spark");
    expect(q.query.type).toBe("Crystal Focus");
  });

  it("unidentified base is searched as exact with identified=false only when enabled", () => {
    const { item, preset } = load("unidentified-tier");
    expect(preset.id).toBe("filters.preset_exact");
    const q = buildTradeQuery(item, preset);
    // tier 4 < 5 -> disabled by EE2 rule, so not part of the query
    expect(q.query.filters.misc_filters?.filters.unidentified_tier).toBeUndefined();
  });

  it("every fixture that parses yields a JSON-serializable query without NaN/undefined leaks", () => {
    for (const name of fixtureNames()) {
      const r = parseItem(fixture(name));
      if (!r.ok) continue;
      const q = buildTradeQuery(r.value, createDefaultPreset(r.value, OPTS));
      expect(JSON.parse(JSON.stringify(q))).toEqual(q);
      expect(JSON.stringify(q)).not.toMatch(/null|NaN/);
    }
  });
});
