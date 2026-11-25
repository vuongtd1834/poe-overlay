/**
 * Guards against sending unknown filter ids to trade2 (GGG answers 400). The allow-list was
 * verified live against /api/trade2/data/filters; every id the builder can emit must be in it.
 */
import { describe, expect, it } from "vitest";
import { parseItem } from "../../parser";
import { fixture, fixtureNames, loadTestGameData } from "../../parser/__tests__/test-helpers";
import { buildTradeQuery, createDefaultPreset, type FilterPreset } from "..";

await loadTestGameData();

const ALLOWED: Record<string, string[]> = {
  status_filters: ["status"],
  type_filters: ["category", "rarity", "ilvl", "quality"],
  equipment_filters: [
    "damage", "aps", "crit", "dps", "pdps", "edps", "reload_time", "ar", "ev", "es",
    "ward", "block", "spirit", "rune_sockets", "total_augment_sockets",
  ], // prettier-ignore
  req_filters: ["lvl", "str", "dex", "int"],
  map_filters: [
    "map_tier", "map_packsize", "map_magic_monsters", "map_iir", "map_rare_monsters",
    "map_revives", "map_bonus", "map_gold", "map_experience", "ultimatum_hint",
  ], // prettier-ignore
  misc_filters: [
    "gem_level", "gem_sockets", "area_level", "stack_size", "identified", "fractured_item",
    "corrupted", "sanctified", "twice_corrupted", "mutated", "veiled", "desecrated", "crafted",
    "foreseeing", "mirrored", "sanctum_gold", "unidentified_tier",
  ], // prettier-ignore
  trade_filters: ["account", "collapse", "indexed", "sale_type", "fee", "price"],
};

/** Recursively un-disable every `{disabled: true}` toggle so all optional filters are emitted. */
function enableAll<T>(value: T): T {
  if (Array.isArray(value)) return value.map(enableAll) as T;
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [k, k === "disabled" ? false : enableAll(v)]),
    ) as T;
  }
  return value;
}

function emittedIds(q: ReturnType<typeof buildTradeQuery>): string[] {
  const out: string[] = [];
  for (const [group, body] of Object.entries(q.query.filters)) {
    const filters = (body as { filters?: Record<string, unknown> }).filters ?? {};
    for (const id of Object.keys(filters)) out.push(`${group}.${id}`);
  }
  return out;
}

const isAllowed = (path: string) => {
  const [group, id] = path.split(".");
  return !!ALLOWED[group]?.includes(id);
};

describe("trade2 filter id allow-list", () => {
  const names = fixtureNames().filter((n) => parseItem(fixture(n)).ok);

  it("covers fixtures", () => expect(names.length).toBeGreaterThan(10));

  it.each(names)("%s: default and fully-enabled presets emit only live-verified ids", (name) => {
    const r = parseItem(fixture(name));
    if (!r.ok) throw new Error(name);
    const base = createDefaultPreset(r.value, { league: "Standard" });
    for (const preset of [base, enableAll<FilterPreset>(base)]) {
      const emitted = emittedIds(buildTradeQuery(r.value, preset));
      expect(
        emitted.filter((p) => !isAllowed(p)),
        `${name}: unknown ids`,
      ).toEqual([]);
    }
  });

  it("ultimatum_hint is a valid map filter id", () => {
    expect(isAllowed("map_filters.ultimatum_hint")).toBe(true);
  });
});
