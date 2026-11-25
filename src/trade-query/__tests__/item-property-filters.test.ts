/** Item-property filters (AR/EV/ES, DPS, waystone) on real EE2 fixtures. */
import { describe, expect, it } from "vitest";
import { parseItem, type ParsedItem } from "../../parser";
import { propAt20Quality, QUALITY_STATS } from "../../parser/calc-q20";
import { fixture, loadTestGameData } from "../../parser/__tests__/test-helpers";
import {
  buildTradeQuery,
  createDefaultPreset,
  ELEMENTAL_INFO_KEYS,
  ItemIsElementalModifier,
  type FilterPreset,
  type StatFilter,
} from "..";

await loadTestGameData();

function load(name: string): { item: ParsedItem; preset: FilterPreset } {
  const r = parseItem(fixture(name));
  if (!r.ok) throw new Error(`${name}: ${r.error.code}`);
  return { item: r.value, preset: createDefaultPreset(r.value, { league: "Standard" }) };
}

const prop = (p: FilterPreset, id: string): StatFilter => {
  const f = p.stats.find((s) => s.tradeId[0] === id);
  if (!f) throw new Error(`no property filter ${id}`);
  return f;
};
const withTick = (p: FilterPreset, id: string, disabled: boolean): FilterPreset => ({
  ...p,
  stats: p.stats.map((s) => (s.tradeId[0] === id ? { ...s, disabled } : s)),
});
const equip = (item: ParsedItem, p: FilterPreset) =>
  buildTradeQuery(item, p).query.filters.equipment_filters?.filters ?? {};

describe("weapon property filters", () => {
  it("bow: total + physical DPS pre-ticked, aps/crit unticked, all tagged Property", () => {
    const { item, preset } = load("bow-three-augments");
    expect(prop(preset, "item.total_dps").disabled).toBe(false);
    expect(prop(preset, "item.physical_dps").disabled).toBe(false);
    expect(prop(preset, "item.aps").disabled).toBe(true);
    expect(prop(preset, "item.crit").disabled).toBe(true);
    expect(prop(preset, "item.aps").tag).toBe("property");

    const f = equip(item, preset);
    expect(f.dps?.min).toBe(prop(preset, "item.total_dps").roll!.min);
    expect(f.pdps?.min).toBe(prop(preset, "item.physical_dps").roll!.min);
    expect(f.aps).toBeUndefined();
    expect(f.crit).toBeUndefined();
    expect(f.dps?.min).toBeGreaterThan(0);
  });

  it("ticking aps / crit adds them; unticking dps removes it", () => {
    const { item, preset } = load("bow-three-augments");
    const f = equip(
      item,
      withTick(
        withTick(withTick(preset, "item.aps", false), "item.crit", false),
        "item.total_dps",
        true,
      ),
    );
    expect(f.aps?.min).toBeCloseTo(1.25);
    expect(f.crit?.min).toBeGreaterThan(0);
    expect(f.dps).toBeUndefined();
  });

  it("mods folded into the DPS rows are not duplicated as stat filters", () => {
    const { preset } = load("high-damage-rare-item");
    // fractured/desecrated copies are re-added (hidden, unticked) like EE2; plain mods are not
    const refs = preset.stats.filter((s) => !s.hidden).map((s) => s.statRef);
    expect(refs).not.toContain("#% increased Physical Damage");
    expect(refs).not.toContain("#% increased Attack Speed");
    expect(refs).not.toContain("Adds # to # Physical Damage");
  });

  it("crossbow: reload time is inverted (max, not min)", () => {
    const { item, preset } = load("high-damage-rare-item");
    const reload = prop(preset, "item.reload_time");
    expect(reload.roll!.min === undefined || reload.roll!.min === "").toBe(true);
    const f = equip(item, withTick(preset, "item.reload_time", false));
    expect(f.reload_time?.max).toBeGreaterThan(0);
    expect(f.reload_time?.min).toBeUndefined();
  });

  it("low elemental share hides + unticks Elemental DPS; physical share hides physical", () => {
    const rare = load("rare-item").preset; // mostly elemental bow
    expect(prop(rare, "item.physical_dps")).toMatchObject({
      disabled: true,
      hidden: "filters.hide_phys_dps",
    });
    expect(prop(rare, "item.elemental_dps").disabled).toBe(false);
  });

  it("elemental DPS restricted to one element adds a NOT group of the others", () => {
    const { item, preset } = load("rare-item");
    const ele = prop(preset, "item.elemental_dps");
    expect(ele.option?.value).toBe(ItemIsElementalModifier.Any);
    expect(Object.keys(ele.additionalInfo?.elementalInfo ?? {})).toContain(ELEMENTAL_INFO_KEYS[0]);

    const anyQuery = buildTradeQuery(item, preset).query.stats;
    expect(anyQuery.some((g) => g.type === "not")).toBe(false);

    const fire: FilterPreset = {
      ...preset,
      stats: preset.stats.map((s) =>
        s === ele ? { ...s, option: { value: ItemIsElementalModifier.Fire } } : s,
      ),
    };
    const not = buildTradeQuery(item, fire).query.stats.find((g) => g.type === "not");
    expect(not?.filters.length).toBeGreaterThan(0);
  });

  it("sceptre: spirit filter ticked -> equipment_filters.spirit", () => {
    const { item, preset } = load("spectre-inc-spirit");
    expect(equip(item, preset).spirit?.min).toBe(prop(preset, "item.spirit").roll!.min);
  });
});

describe("armour property filters", () => {
  it("body armour: armour pre-ticked at q20-adjusted value", () => {
    const { item, preset } = load("armour-high-value-rare-item");
    const ar = prop(preset, "item.armour");
    expect(ar.disabled).toBe(false);
    expect(ar.tag).toBe("property");
    // q20 adjusted value is never below the displayed value
    const q20 = propAt20Quality(item.armourAR!, QUALITY_STATS.ARMOUR, item).roll.value;
    expect(q20).toBeGreaterThanOrEqual(item.armourAR!);
    expect(ar.roll!.value).toBe(Math.trunc(q20));
    expect(equip(item, preset).ar?.min).toBe(ar.roll!.min);
  });

  it("flat/increased armour mods are folded into the armour row", () => {
    const { preset } = load("armour-high-value-rare-item");
    const refs = preset.stats.map((s) => s.statRef);
    expect(refs).not.toContain("# to Armour");
    expect(refs).not.toContain("#% increased Armour");
  });

  it("propAt20Quality raises a low-quality item to 20%", () => {
    const { item } = load("armour-high-value-rare-item");
    const lowQ = { ...item, quality: 0, armourAR: 1000, statsByType: [] } as ParsedItem;
    const q20 = propAt20Quality(1000, QUALITY_STATS.ARMOUR, lowQ).roll.value;
    expect(q20).toBeCloseTo(1200);
  });
});

describe("waystone property filters", () => {
  it("rows exist but are unticked by default (no map property filter in query)", () => {
    const { item, preset } = load("rare-map-fake-all-props");
    expect(prop(preset, "item.map_pack_size").disabled).toBe(true);
    expect(prop(preset, "item.map_drop_chance").disabled).toBe(true);
    const mapFilters = buildTradeQuery(item, preset).query.filters.map_filters?.filters ?? {};
    expect(Object.keys(mapFilters)).toEqual(["map_tier"]);
  });

  it("ticking pack size / drop chance / item rarity sends min only", () => {
    const { item, preset } = load("rare-map-fake-all-props");
    let p = preset;
    for (const id of ["item.map_pack_size", "item.map_drop_chance", "item.map_item_rarity"]) {
      p = withTick(p, id, false);
    }
    const m = buildTradeQuery(item, p).query.filters.map_filters?.filters as Record<
      string,
      { min?: number; max?: number }
    >;
    expect(m.map_packsize.min).toBe(prop(preset, "item.map_pack_size").roll!.min);
    expect(m.map_bonus.min).toBeGreaterThan(0);
    expect(m.map_iir.min).toBeGreaterThan(0);
    expect(m.map_packsize.max).toBeUndefined();
  });
});
