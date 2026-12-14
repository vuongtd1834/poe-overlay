/**
 * PoE2 1.0 data: stat groups (stats.ndjson "resolve v2") and new item classes.
 * Unit tests use synthetic groups; the rest runs against the bundled 1.0 data.
 */
import { beforeAll, describe, expect, it } from "vitest";
import {
  STAT_BY_MATCH_STR,
  STAT_BY_MATCH_STR_V2,
  STAT_BY_REF,
  isStatGroup,
  pseudoStatByRef,
  type Stat,
  type StatGroup,
} from "../../assets/data";
import { ItemCategory, ItemRarity, parseItem } from "..";
import { ModifierType } from "../modifiers";
import { resolveStatGroup } from "../stat-group-resolver";
import { CATEGORY_TO_TRADE_ID } from "../../trade-query/trade-category-ids";
import { fixture, loadTestGameData } from "./test-helpers";

beforeAll(loadTestGameData);

const mkStat = (ref: string, ids: Record<string, string[]>, matcher = ref): Stat => ({
  ref,
  better: 1,
  matchers: [{ string: matcher }],
  trade: { ids },
});
const local = mkStat("# to Armour", { explicit: ["explicit.local"] });
const global = mkStat("# to Armour", { explicit: ["explicit.global"], implicit: ["implicit.g"] });
const q = (over: Partial<Parameters<typeof resolveStatGroup>[1]> = {}) => ({
  matchStr: "# to Armour",
  modType: ModifierType.Explicit,
  ...over,
});

describe("resolveStatGroup (synthetic groups)", () => {
  const select: StatGroup = {
    resolve: { strat: "select", test: ["ARMOUR", null] },
    stats: [local, global],
  };

  it("select: category family wins, otherwise the catch-all member", () => {
    expect(resolveStatGroup(select, q({ itemCategory: ItemCategory.Targe }))).toBe(local);
    expect(resolveStatGroup(select, q({ itemCategory: ItemCategory.Ring }))).toBe(global);
    expect(resolveStatGroup(select, q())).toBe(global);
  });

  it("select: falls back to rarity when no category matches", () => {
    const byRarity: StatGroup = {
      resolve: { strat: "select", test: [ItemRarity.Unique, null] },
      stats: [local, global],
    };
    expect(resolveStatGroup(byRarity, q({ itemRarity: ItemRarity.Unique }))).toBe(local);
    expect(resolveStatGroup(byRarity, q({ itemRarity: ItemRarity.Rare }))).toBe(global);
  });

  it("only members existing on trade for the mod type are candidates", () => {
    // Only `global` has an implicit id, so it wins regardless of category.
    expect(
      resolveStatGroup(
        select,
        q({ modType: ModifierType.Implicit, itemCategory: ItemCategory.Helmet }),
      ),
    ).toBe(global);
    expect(resolveStatGroup(select, q({ modType: ModifierType.Enchant }))).toBeUndefined();
  });

  it("only-type: per mod type category test", () => {
    const g: StatGroup = {
      resolve: { strat: "only-type", test: [{ explicit: "Body Armour" }, null] },
      stats: [local, global],
    };
    expect(resolveStatGroup(g, q({ itemCategory: ItemCategory.BodyArmour }))).toBe(local);
    expect(resolveStatGroup(g, q({ itemCategory: ItemCategory.Amulet }))).toBe(global);
  });

  it("with-ref: unique ref name picks its member", () => {
    const g: StatGroup = {
      resolve: { strat: "with-ref", test: ["Some Unique", null] },
      stats: [local, global],
    };
    expect(resolveStatGroup(g, q({ refName: "Some Unique" }))).toBe(local);
    expect(resolveStatGroup(g, q({ refName: "Other" }))).toBe(global);
  });

  it("filter: category-allowed member whose matcher equals the text", () => {
    const a = mkStat("#(A-B)", { explicit: ["explicit.a"] }, "Alpha");
    const b = mkStat("#(A-B)", { explicit: ["explicit.b"] }, "Beta");
    const g: StatGroup = { resolve: { strat: "filter", test: ["Jewel", "Jewel"] }, stats: [a, b] };
    expect(resolveStatGroup(g, q({ matchStr: "Beta", itemCategory: ItemCategory.Jewel }))).toBe(b);
    expect(resolveStatGroup(g, q({ matchStr: "Beta", itemCategory: ItemCategory.Ring }))).toBe(
      undefined,
    );
  });

  it("trivial-merge: unions trade ids without mutating the shared stats", () => {
    const g: StatGroup = { resolve: { strat: "trivial-merge" }, stats: [local, global] };
    const merged = resolveStatGroup(g, q())!;
    expect(merged.trade.ids.explicit).toEqual(["explicit.local", "explicit.global"]);
    expect(merged.trade.ids.implicit).toEqual(["implicit.g"]);
    expect(local.trade.ids.explicit).toEqual(["explicit.local"]);
    expect(local.trade.ids.implicit).toBeUndefined();
  });
});

describe("1.0 bundled data", () => {
  it("indexes grouped stats by matcher and ref", () => {
    const line = STAT_BY_MATCH_STR_V2("# to Accuracy Rating");
    expect(line && isStatGroup(line)).toBe(true);
    // Ambiguous without item context.
    expect(STAT_BY_MATCH_STR("# to Accuracy Rating")).toBeUndefined();
    expect(STAT_BY_REF("# to Accuracy Rating")?.ref).toBe("# to Accuracy Rating");
    expect(pseudoStatByRef("# Empty Modifiers")?.trade.ids.pseudo?.[0]).toMatch(/^pseudo\./);
  });

  it("weapon accuracy resolves to the local stat only", () => {
    const r = parseItem(fixture("rare-item"));
    if (!r.ok) throw new Error(r.error.message);
    const acc = r.value.newMods
      .flatMap((m) => m.stats)
      .find((s) => s.stat.ref === "# to Accuracy Rating");
    expect(acc?.stat.trade.ids.explicit).toEqual(["explicit.stat_691932474"]);
  });

  it("Targe is a shield on trade; ZWSP in copied text is ignored", () => {
    const r = parseItem(fixture("normal-shield").replace("Polished Targe", "Polished​ Targe"));
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.category).toBe(ItemCategory.Targe);
    expect(CATEGORY_TO_TRADE_ID.get(ItemCategory.Targe)).toBe("armour.shield");
  });

  it("knows 1.0 trap bases", () => {
    const r = parseItem(
      "Item Class: Traps\nRarity: Normal\nAmphora Trap\n--------\nItem Level: 80\n",
    );
    if (!r.ok) throw new Error(r.error.message);
    expect(r.value.category).toBe(ItemCategory.Trap);
    expect(CATEGORY_TO_TRADE_ID.get(ItemCategory.Trap)).toBe("weapon.trap");
  });
});
