import { describe, expect, it } from "vitest";
import {
  ITEM_BY_REF,
  STAT_BY_MATCH_STR,
  STAT_BY_REF,
  TRADE_ITEM_BY_REF,
  TRADE_STAT_BY_MATCH_STR,
  clearTradeData,
  initGameData,
  setTradeData,
} from "../../assets/data";
import { ItemCategory } from "..";
import { fsDataSource } from "./test-helpers";

describe("game data loader", () => {
  it("loads + indexes bundled data in < 300ms (first call in this module)", async () => {
    const t0 = performance.now();
    await initGameData(fsDataSource);
    expect(performance.now() - t0).toBeLessThan(300);
  });

  it("is idempotent (shared promise)", async () => {
    expect(initGameData(fsDataSource)).toBe(initGameData(fsDataSource));
  });

  it("looks up items by ref name and stats by matcher/ref", async () => {
    await initGameData(fsDataSource);
    const bow = ITEM_BY_REF("ITEM", "Obliterator Bow");
    expect(bow?.[0].craftable?.category).toBe(ItemCategory.Bow);
    expect(ITEM_BY_REF("ITEM", "No Such Base")).toBeUndefined();
    const found = STAT_BY_MATCH_STR("# to Strength");
    expect(found?.stat.ref).toBe("# to Strength");
    expect(STAT_BY_REF("# to Strength")).toBe(found?.stat);
  });
});

describe("trade data registry (injected, no network)", () => {
  it("is empty until injected, then resolves names and stat text", () => {
    clearTradeData();
    expect(TRADE_ITEM_BY_REF({ name: "Zzz Item" })).toBeUndefined();
    setTradeData({
      items: { result: [{ entries: [{ type: "Zzz Item", text: "Zzz Unique" }] }] },
      stats: { result: [{ id: "explicit", entries: [{ id: "explicit.stat_1", text: "# test" }] }] },
    });
    expect(TRADE_ITEM_BY_REF({ name: "Zzz Item" })?.[0].refName).toBe("Zzz Item");
    expect(TRADE_STAT_BY_MATCH_STR("# test")).toEqual({ explicit: ["explicit.stat_1"] });
    clearTradeData();
    expect(TRADE_STAT_BY_MATCH_STR("# test")).toBeUndefined();
  });
});
