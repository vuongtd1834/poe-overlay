/**
 * Ended temp league: trade2 answers every search with 400 "Invalid query". The saved league is
 * re-validated at startup (A) and after a search 400 (B), switching to `leagues[0]`.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../app";
import { initI18n } from "../../i18n/i18n-init";
import { fixture, loadTestGameData } from "../../parser/__tests__/test-helpers";
import { replacementLeague } from "../league-validation";
import { createFakeBridge, defaultSettings } from "./fake-bridge";

beforeAll(async () => void (await loadTestGameData()));
beforeEach(() => void initI18n("en"));
afterEach(() => vi.restoreAllMocks());

const L = (id: string) => ({ id, text: id });
const live = [L("Standard"), L("Hardcore")];
const settingsWith = (league: string) =>
  vi.fn(async () => ({ settings: { ...defaultSettings, league }, recovered: false }));
const invalidQuery = { kind: "upstream", status: 400, message: "Invalid query" };

async function setup(overrides = {}) {
  const fake = createFakeBridge(overrides);
  render(<App bridge={fake.bridge} loadGameData={loadTestGameData} />);
  await waitFor(() => expect(fake.bridge.onItemCopied).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Loading item data...")).toBeNull());
  return fake;
}

async function searchRareItem(fake: ReturnType<typeof createFakeBridge>) {
  act(() => fake.emitCopied(fixture("rare-item")));
  const panel = await screen.findByRole("region", { name: "Trade filters" });
  fireEvent.click(within(panel).getByText("Search"));
}

describe("replacementLeague", () => {
  it("keeps a listed league", () => {
    expect(replacementLeague("Hardcore", live)).toBeNull();
  });
  it("replaces an ended or empty league with the first listed one", () => {
    expect(replacementLeague("Rise of the Abyssal", live)).toBe("Standard");
    expect(replacementLeague("", live)).toBe("Standard");
  });
  it("never switches on an empty (unknown) list", () => {
    expect(replacementLeague("Rise of the Abyssal", [])).toBeNull();
  });
});

describe("A: startup re-validates the saved league", () => {
  it("ended league -> saved as leagues[0] + notice", async () => {
    const fake = await setup({
      getSettings: settingsWith("Rise of the Abyssal"),
      leaguesList: vi.fn(async () => live),
    });
    await waitFor(() =>
      expect(fake.bridge.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ league: "Standard" }),
      ),
    );
    const notice = await screen.findByTestId("league-notice");
    expect(notice.textContent).toContain('"Rise of the Abyssal" has ended');
    fireEvent.click(within(notice).getByText("OK"));
    expect(screen.queryByTestId("league-notice")).toBeNull();
  });

  it("listed league is left alone (no save, no notice)", async () => {
    const fake = await setup({
      getSettings: settingsWith("Hardcore"),
      leaguesList: vi.fn(async () => live),
    });
    await waitFor(() => expect(fake.bridge.leaguesList).toHaveBeenCalled());
    expect(fake.bridge.saveSettings).not.toHaveBeenCalled();
    expect(screen.queryByTestId("league-notice")).toBeNull();
  });
});

describe("B: search 400 re-validates the league once", () => {
  it("league ended since startup -> forced reload, switch, notice instead of bad-query", async () => {
    const leaguesList = vi
      .fn()
      .mockResolvedValueOnce([L("Rise of the Abyssal"), ...live]) // stale at startup
      .mockResolvedValue(live); // forced reload after the 400
    const tradeSearch = vi.fn(async () => Promise.reject(invalidQuery));
    const fake = await setup({
      getSettings: settingsWith("Rise of the Abyssal"),
      leaguesList,
      tradeSearch,
    });
    await searchRareItem(fake);
    await screen.findByTestId("league-notice");
    expect(leaguesList).toHaveBeenLastCalledWith(true);
    expect(fake.bridge.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ league: "Standard" }),
    );
    expect(screen.queryByText(/rejected this query/)).toBeNull();
    // Next search uses the new league.
    tradeSearch.mockResolvedValueOnce({ queryId: "q2", total: 0, ids: [] } as never);
    fireEvent.click(
      within(screen.getByRole("region", { name: "Trade filters" })).getByText("Search"),
    );
    await waitFor(() =>
      expect(tradeSearch).toHaveBeenLastCalledWith("Standard", expect.anything()),
    );
  });

  it("league still listed -> keeps the bad-query banner", async () => {
    const leaguesList = vi.fn(async () => live);
    const fake = await setup({
      getSettings: settingsWith("Standard"),
      leaguesList,
      tradeSearch: vi.fn(async () => Promise.reject(invalidQuery)),
    });
    await searchRareItem(fake);
    await screen.findByText(/rejected this query/);
    expect(leaguesList).toHaveBeenLastCalledWith(true);
    expect(fake.bridge.saveSettings).not.toHaveBeenCalled();
  });

  it("non-400 errors do not reload leagues", async () => {
    const leaguesList = vi.fn(async () => live);
    const fake = await setup({
      getSettings: settingsWith("Standard"),
      leaguesList,
      tradeSearch: vi.fn(async () => Promise.reject({ ...invalidQuery, status: 503 })),
    });
    await searchRareItem(fake);
    await screen.findByText(/returned an error \(503\)/);
    expect(leaguesList).toHaveBeenCalledTimes(1);
  });
});
