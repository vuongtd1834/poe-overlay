/** Regression tests for the MVP code-review findings (C1, H1, H2, M4, L8, io error). */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./app";
import { initI18n } from "./i18n/i18n-init";
import { fixture, loadTestGameData } from "./parser/__tests__/test-helpers";
import { createFakeBridge, defaultSettings } from "./ui/__tests__/fake-bridge";
import type { RateLimitState } from "./ui/tauri-contract-types";

beforeAll(async () => void (await loadTestGameData()));
beforeEach(() => void initI18n("en"));
afterEach(() => vi.restoreAllMocks());

async function setup(overrides = {}) {
  const fake = createFakeBridge(overrides);
  render(<App bridge={fake.bridge} loadGameData={loadTestGameData} />);
  await waitFor(() => expect(fake.bridge.onItemCopied).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Loading item data...")).toBeNull());
  return fake;
}

const state = (over: Partial<RateLimitState> = {}): RateLimitState => ({
  key: "search",
  policy: "p",
  windows: [{ hits: 5, periodSecs: 10, max: 3, used: 1 }],
  lockedForSecs: null,
  ...over,
});

describe("C1: rate-limit-state is an array", () => {
  it("empty snapshot (what leagues_list emits at startup) does not crash the UI", async () => {
    const fake = await setup();
    act(() => fake.emitLimit());
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate: idle");
    expect(screen.getByText("Settings")).toBeTruthy();
  });

  it("array snapshot drives badge usage and lock countdown", async () => {
    const fake = await setup();
    act(() => fake.emitLimit(state(), state({ key: "fetch", windows: [] })));
    expect(screen.getByTestId("rate-limit-badge").textContent).toContain("1/3");
    act(() => fake.emitLimit(state({ lockedForSecs: 30 })));
    expect(screen.getByTestId("rate-limit-badge").textContent).toContain("30");
  });

  it("a malformed payload never blanks the window (non-array ignored, bad entry boxed)", async () => {
    const fake = await setup();
    // Non-array (old single-object shape) is ignored entirely.
    act(() => (fake.emitRaw as (v: unknown) => void)(state({ lockedForSecs: 30 })));
    expect(screen.getByTestId("rate-limit-badge").textContent).toBe("Rate: idle");
    // Entry missing `windows`: the badge boundary contains the crash; top bar stays usable.
    vi.spyOn(console, "error").mockImplementation(() => {});
    act(() => fake.emitLimit({ key: "x" } as unknown as RateLimitState));
    expect(screen.getByText("Settings")).toBeTruthy();
    expect(screen.getByText("Pause")).toBeTruthy();
    expect(screen.queryByTestId("rate-limit-badge")).toBeNull();
    // A later good snapshot recovers the badge.
    act(() => fake.emitLimit(state()));
    expect(screen.getByTestId("rate-limit-badge")).toBeTruthy();
  });
});

describe("H1: no league -> no search", () => {
  it("Search disabled with hint; tradeSearch never called", async () => {
    const fake = await setup({
      getSettings: vi.fn(async () => ({
        settings: { ...defaultSettings, league: "" },
        recovered: false,
      })),
      leaguesList: vi.fn(async () => []),
    });
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    const btn = within(panel).getByText("Pick a league first") as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.click(btn);
    expect(fake.bridge.tradeSearch).not.toHaveBeenCalled();
  });
});

describe("H2: long gate wait surfaces as a rate_limited countdown", () => {
  it("shows the seconds and counts down; no automatic retry", async () => {
    const tradeSearch = vi.fn(async () => {
      throw { kind: "rate_limited", retryAfterSecs: 3 };
    });
    const fake = await setup({ tradeSearch });
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    fireEvent.click(within(panel).getByText("Search"));
    await screen.findByText("Rate limited. Retry in 3s.");
    await screen.findByText("Rate limited. Retry in 2s.", {}, { timeout: 2500 });
    expect(tradeSearch).toHaveBeenCalledTimes(1);
  });
});

describe("M4: reload leagues forces a refresh", () => {
  it("startup uses cache (force=false); Reload passes force=true", async () => {
    const fake = await setup();
    await waitFor(() => expect(fake.bridge.leaguesList).toHaveBeenCalledWith(false));
    await waitFor(() =>
      expect((screen.getByText("Settings") as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByText("Settings"));
    fireEvent.click(await screen.findByText("Reload leagues"));
    await waitFor(() => expect(fake.bridge.leaguesList).toHaveBeenCalledWith(true));
  });
});

describe("M2: first-run league pick uses the persisted settings Rust returns", () => {
  it("saves {league} via saveSettings and adopts the returned settings", async () => {
    const stored = { ...defaultSettings, league: "", windowPos: { x: 3, y: 4 } };
    const saveSettings = vi.fn(async (s) => ({ ...s, ninjaTtlMin: 5 }));
    const fake = await setup({
      getSettings: vi.fn(async () => ({ settings: stored, recovered: false })),
      saveSettings,
    });
    await waitFor(() => expect(saveSettings).toHaveBeenCalled());
    expect(saveSettings.mock.calls[0]![0]).toMatchObject({ league: "Test League" });
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    await waitFor(() => expect(within(panel).getByText("Search")).toBeTruthy());
  });
});

describe("L8: clearing a numeric min box drops the filter", () => {
  it("empty ilvl min is not sent as 0", async () => {
    const fake = await setup();
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    const box = within(panel).getByLabelText("Item level min") as HTMLInputElement;
    const original = box.value;
    expect(Number(original)).toBeGreaterThan(0);
    fireEvent.click(within(panel).getByLabelText("Item level")); // tick (off by default)
    fireEvent.click(within(panel).getByText("Search"));
    await waitFor(() => expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(1));
    const sent = (c: number) =>
      (fake.bridge.tradeSearch as ReturnType<typeof vi.fn>).mock.calls[c]![1] as {
        query: { filters: { type_filters?: { filters: { ilvl?: unknown } } } };
      };
    expect(sent(0).query.filters.type_filters?.filters.ilvl).toEqual({ min: Number(original) });

    fireEvent.change(box, { target: { value: "" } });
    expect(box.value).toBe("");
    fireEvent.click(within(panel).getByText("Search"));
    await waitFor(() => expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(2));
    expect(sent(1).query.filters.type_filters?.filters.ilvl).toBeUndefined();

    fireEvent.change(box, { target: { value: "70" } });
    fireEvent.click(within(panel).getByText("Search"));
    await waitFor(() => expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(3));
    expect(sent(2).query.filters.type_filters?.filters.ilvl).toEqual({ min: 70 });
  });
});
