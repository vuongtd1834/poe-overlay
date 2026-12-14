/**
 * Regression: after clicking Search our window had keyboard focus, so the next in-game
 * Ctrl+Alt+C / mouse copy button never reached PoE2 and the old item stayed on screen.
 * Search now hands focus back to the game window.
 */
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../../app";
import { initI18n } from "../../i18n/i18n-init";
import { fixture, loadTestGameData } from "../../parser/__tests__/test-helpers";
import { createFakeBridge } from "./fake-bridge";

beforeAll(async () => void (await loadTestGameData()));
beforeEach(() => void initI18n("en"));

async function setup(overrides = {}) {
  const fake = createFakeBridge(overrides);
  render(<App bridge={fake.bridge} loadGameData={loadTestGameData} />);
  await waitFor(() => expect(fake.bridge.onItemCopied).toHaveBeenCalled());
  await waitFor(() => expect(screen.queryByText("Loading item data...")).toBeNull());
  return fake;
}

async function searchRareItem(fake: Awaited<ReturnType<typeof setup>>) {
  act(() => fake.emitCopied(fixture("rare-item")));
  const panel = await screen.findByRole("region", { name: "Trade filters" });
  fireEvent.click(within(panel).getByText("Search"));
  await screen.findByText("25 total results");
}

describe("Search returns focus to the game", () => {
  it("focuses the game on Search; the next copied item replaces the old one", async () => {
    const fake = await setup();
    await searchRareItem(fake);
    expect(fake.bridge.focusGameWindow).toHaveBeenCalledTimes(1);

    act(() => fake.emitCopied(fixture("unique-item")));
    await screen.findByText(/The Eternal Spark/);
    expect(screen.queryByText("25 total results")).toBeNull();
  });

  it("a failing focus call does not break the search", async () => {
    const fake = await setup({ focusGameWindow: vi.fn(async () => Promise.reject("no")) });
    await searchRareItem(fake);
    expect(fake.bridge.tradeFetch).toHaveBeenCalledTimes(1);
  });
});
