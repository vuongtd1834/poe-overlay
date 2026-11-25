import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { initI18n } from "../../i18n/i18n-init";
import { initialState, reducer } from "../app-state-reducer";
import { CurrencyAmount } from "../currency-amount";
import { toUiError, isSupersededError } from "../ui-error";

describe("CurrencyAmount", () => {
  beforeEach(() => void initI18n("en"));
  it("uses divine as primary when >= 1 div and shows both", () => {
    render(<CurrencyAmount exalted={488.4} divine={1} />);
    expect(screen.getByTestId("currency-primary").textContent).toBe("1 div");
    expect(screen.getByTestId("currency-secondary").textContent).toContain("488 ex");
  });
  it("uses exalted as primary below 1 div", () => {
    render(<CurrencyAmount exalted={12.5} divine={0.0256} />);
    expect(screen.getByTestId("currency-primary").textContent).toBe("12.5 ex");
    expect(screen.getByTestId("currency-secondary").textContent).toContain("0.03 div");
  });
});

describe("reducer", () => {
  it("rate-limit snapshot replaces the map and stores receive time", () => {
    const search = { key: "search", policy: null, windows: [], lockedForSecs: 5 };
    const fetch = { key: "fetch", policy: null, windows: [], lockedForSecs: null };
    const s1 = reducer(initialState, { type: "limits", at: 42, states: [search, fetch] });
    expect(s1.limits.search?.lockedForSecs).toBe(5);
    expect(Object.keys(s1.limits).sort()).toEqual(["fetch", "search"]);
    expect(s1.limitsReceivedAt).toBe(42);
    // Replace, not merge: vanished buckets disappear; empty snapshot clears everything.
    expect(Object.keys(reducer(s1, { type: "limits", at: 43, states: [fetch] }).limits)).toEqual([
      "fetch",
    ]);
    expect(reducer(s1, { type: "limits", at: 44, states: [] }).limits).toEqual({});
  });
  it("parseFailed clears current item and results", () => {
    const s = reducer(
      { ...initialState, search: { ...initialState.search, status: "done", total: 3 } },
      { type: "parseFailed", failure: { rawText: "x", code: "item.empty", message: "" } },
    );
    expect(s.search.status).toBe("idle");
    expect(s.parseFailure?.rawText).toBe("x");
  });
});

describe("ui-error", () => {
  it("maps AppError wire shapes", () => {
    expect(toUiError({ kind: "rate_limited", retryAfterSecs: 12 })).toEqual({
      kind: "rate_limited",
      retryAfterSecs: 12,
    });
    expect(toUiError({ kind: "upstream", status: 400, message: "bad" })).toMatchObject({
      status: 400,
    });
    expect(toUiError({ kind: "io", message: "disk full" })).toEqual({
      kind: "io",
      message: "disk full",
    });
    expect(toUiError("oops")).toEqual({ kind: "unknown", message: "oops" });
  });
  it("detects superseded cancel", () => {
    expect(isSupersededError({ kind: "network", message: "request superseded by newer" })).toBe(
      true,
    );
    expect(isSupersededError({ kind: "network", message: "timeout" })).toBe(false);
  });
});
