import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { App } from "./app";
import { initI18n } from "./i18n/i18n-init";
import { fixture, loadTestGameData } from "./parser/__tests__/test-helpers";
import { createFakeBridge } from "./ui/__tests__/fake-bridge";

beforeAll(async () => void (await loadTestGameData()));
beforeEach(() => void initI18n("en"));

async function setup(overrides = {}) {
  const fake = createFakeBridge(overrides);
  render(<App bridge={fake.bridge} loadGameData={loadTestGameData} />);
  await waitFor(() => expect(fake.bridge.onItemCopied).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Loading item data...")).toBeNull());
  return fake;
}

describe("App", () => {
  it("shows the Ctrl+Alt+C hint when idle", async () => {
    await setup();
    expect(screen.getByText(/Ctrl\+Alt\+C/)).toBeTruthy();
  });

  it("rare item: pre-ticked filters, no request until Search, then 2 commands", async () => {
    const fake = await setup();
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    expect(fake.bridge.tradeSearch).not.toHaveBeenCalled();
    expect(fake.bridge.priceLookup).not.toHaveBeenCalled();

    fireEvent.click(within(panel).getByText("Search"));
    await screen.findByText("25 total results");
    expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(1);
    expect(fake.bridge.tradeFetch).toHaveBeenCalledTimes(1);
    expect(vi_calls(fake.bridge.tradeFetch)[1]).toHaveLength(10);

    // load more = exactly one more fetch of the next 10 ids
    fireEvent.click(screen.getByText("Load 10 more"));
    await waitFor(() => expect(fake.bridge.tradeFetch).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(screen.getAllByRole("row")).toHaveLength(21));
    expect(vi_calls(fake.bridge.tradeFetch, 1)[1]).toEqual([
      "id10",
      "id11",
      "id12",
      "id13",
      "id14",
      "id15",
      "id16",
      "id17",
      "id18",
      "id19",
    ]);
  });

  it("trade link opens the query with the league captured at search time", async () => {
    const fake = await setup({
      leaguesList: async () => [
        { id: "Test League", text: "Test League" },
        { id: "Other League", text: "Other League" },
      ],
    });
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    fireEvent.click(within(panel).getByText("Search"));
    await screen.findByText("25 total results");

    // Switching league after the search must not change the link (query id belongs to old league).
    fireEvent.click(screen.getByText("Settings"));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("League"), {
      target: { value: "Other League" },
    });
    fireEvent.click(within(dialog).getByText("Save"));
    await waitFor(() =>
      expect(fake.bridge.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ league: "Other League" }),
      ),
    );

    fireEvent.click(screen.getAllByRole("button", { name: OPEN_TRADE })[0]);
    await waitFor(() => expect(fake.bridge.openTradeSearch).toHaveBeenCalledOnce());
    expect(vi_calls(fake.bridge.openTradeSearch)).toEqual(["Test League", "q1"]);
  });

  it("browser open failure: own message, no retry, listings and load more kept", async () => {
    const fake = await setup({
      openTradeSearch: async () => Promise.reject({ kind: "io", message: "no browser" }),
    });
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    fireEvent.click(within(panel).getByText("Search"));
    await screen.findByText("25 total results");
    fireEvent.click(screen.getAllByRole("button", { name: OPEN_TRADE })[0]);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not open the trade site in your browser.");
    expect(within(alert).queryByText("Retry")).toBeNull();
    expect(screen.getAllByRole("button", { name: OPEN_TRADE })).toHaveLength(10);
    expect((screen.getByText("Load 10 more") as HTMLButtonElement).disabled).toBe(false);
  });

  it("unticking a stat removes it from the built query", async () => {
    const fake = await setup();
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    fireEvent.click(within(panel).getByText("Search"));
    await waitFor(() => expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(1));
    const before = statIds(vi_calls(fake.bridge.tradeSearch)[1]);
    expect(before.length).toBeGreaterThan(0);

    act(() => fake.emitCopied(fixture("rare-item"))); // fresh item resets results
    const panel2 = await screen.findByRole("region", { name: "Trade filters" });
    const ticked = within(panel2)
      .getAllByRole("checkbox")
      .filter((c) => (c as HTMLInputElement).checked && !(c as HTMLInputElement).disabled);
    fireEvent.click(ticked[ticked.length - 1]!);
    fireEvent.click(within(panel2).getByText("Search"));
    await waitFor(() => expect(fake.bridge.tradeSearch).toHaveBeenCalledTimes(2));
    const after = statIds(vi_calls(fake.bridge.tradeSearch, 1)[1]);
    expect((ticked[ticked.length - 1] as HTMLInputElement).checked).toBe(false);
    expect(after.length).toBe(before.length - 1);
    expect(before).toEqual(expect.arrayContaining(after));
  });

  it("currency routes to aggregator: price shown (ex + div), no filters until Search trade", async () => {
    const fake = await setup({
      priceLookup: vi.fn(async () => ({
        name: "Exalted Orb",
        exalted: 1,
        divine: 0.002,
        listingCount: null,
        updatedAt: Date.now() - 60_000,
        stale: true,
      })),
    });
    act(() => fake.emitCopied(CURRENCY));
    expect(await screen.findByTestId("currency-primary")).toBeTruthy();
    expect(fake.bridge.priceLookup).toHaveBeenCalledWith("Test League", "Currency", "Exalted Orb");
    expect(screen.getByText("stale")).toBeTruthy();
    expect(screen.queryByRole("region", { name: "Trade filters" })).toBeNull();
    fireEvent.click(screen.getByText("Search trade"));
    expect(screen.getByRole("region", { name: "Trade filters" })).toBeTruthy();
  });

  it("aggregator null result says no price and offers trade search", async () => {
    const fake = await setup();
    act(() => fake.emitCopied(CURRENCY));
    expect(await screen.findByText("No aggregator price for this item.")).toBeTruthy();
    expect(screen.getByText("Search trade")).toBeTruthy();
  });

  it("parse failure shows friendly message and copy-raw button", async () => {
    const fake = await setup();
    act(() => fake.emitCopied("this is not an item"));
    expect(await screen.findByText("Cannot read item")).toBeTruthy();
    expect(screen.getByText("Copy raw text")).toBeTruthy();
  });

  it("pause toggle calls set_paused and reflects watcher-state", async () => {
    const fake = await setup();
    fireEvent.click(screen.getByText("Pause"));
    await waitFor(() => expect(fake.bridge.setPaused).toHaveBeenCalledWith(true));
    expect(screen.getByTestId("pause-badge").textContent).toBe("Paused");
    act(() => fake.emitWatcher(false));
    expect(screen.getByTestId("pause-badge").textContent).toBe("Watching");
  });

  it("rate-limit lock disables Search", async () => {
    const fake = await setup();
    act(() => fake.emitCopied(fixture("rare-item")));
    const panel = await screen.findByRole("region", { name: "Trade filters" });
    act(() => fake.emitLimit({ key: "search", policy: "p", windows: [], lockedForSecs: 30 }));
    expect((within(panel).getByText("Rate limited") as HTMLButtonElement).disabled).toBe(true);
  });

  it("language switch in settings persists via save_settings", async () => {
    const fake = await setup();
    await waitFor(() =>
      expect((screen.getByText("Settings") as HTMLButtonElement).disabled).toBe(false),
    );
    fireEvent.click(screen.getByText("Settings"));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByLabelText("Language"), { target: { value: "vi" } });
    fireEvent.click(within(dialog).getByText("Save"));
    await waitFor(() =>
      expect(fake.bridge.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ language: "vi" }),
      ),
    );
    await screen.findByText("Cài đặt");
  });
});

const CURRENCY = `Item Class: Stackable Currency
Rarity: Currency
Exalted Orb
--------
Stack Size: 3/20
--------
Augments a Magic item with a new random modifier
--------
Right click this item then left click a Magic item to apply it.
`;

// helpers
const OPEN_TRADE = "Open this search on the trade site (default browser) to contact the seller";
import type { Mock } from "vitest";
function vi_calls(fn: unknown, n = 0): unknown[] {
  return (fn as Mock).mock.calls[n] as unknown[];
}
function statIds(query: unknown): string[] {
  const q = query as { query: { stats: Array<{ filters: Array<{ id: string }> }> } };
  return q.query.stats.flatMap((g) => g.filters.map((f) => f.id));
}
