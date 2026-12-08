import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { initI18n } from "../../i18n/i18n-init";
import { emptySearch, type SearchState } from "../app-state-reducer";
import { ListingTable } from "../listing-table";
import { formatRelativeTime } from "../format-helpers";

const NOW = Date.parse("2026-11-25T12:00:00Z");
const listing = (id: string, amount: number | null) => ({
  id,
  priceAmount: amount,
  priceCurrency: "divine",
  indexed: "2026-11-25T09:00:00Z",
});

function renderTable(search: SearchState, blocked = false) {
  const onLoadMore = vi.fn();
  const onRetry = vi.fn();
  const onOpenTrade = vi.fn();
  render(
    <ListingTable
      search={search}
      language="en"
      blocked={blocked}
      onLoadMore={onLoadMore}
      onRetry={onRetry}
      onOpenTrade={onOpenTrade}
      now={NOW}
    />,
  );
  return { onLoadMore, onRetry, onOpenTrade };
}

describe("ListingTable", () => {
  beforeEach(() => void initI18n("en"));

  it("renders price, amount, listed time and total; no seller names", () => {
    renderTable({
      ...emptySearch,
      status: "done",
      total: 40,
      ids: ["a", "b", "c"],
      listings: [listing("a", 2.5), listing("b", null)],
    });
    expect(screen.getByText("40 total results")).toBeTruthy();
    expect(screen.getAllByText("3 hours ago")).toHaveLength(2);
    expect(screen.getByText("2.5")).toBeTruthy();
    expect(screen.queryByText(/account/i)).toBeNull();
  });

  it("last column: one trade-site link per row, each calls onOpenTrade", () => {
    const { onOpenTrade } = renderTable({
      ...emptySearch,
      status: "done",
      total: 2,
      ids: ["a", "b"],
      listings: [listing("a", 1), listing("b", 2)],
    });
    const headers = screen.getAllByRole("columnheader");
    expect(headers[headers.length - 1].textContent).toBe("Seller");
    const links = screen.getAllByRole("button", {
      name: "Open this search on the trade site (default browser) to contact the seller",
    });
    expect(links[0].textContent).toBe("Trade ↗");
    expect(links).toHaveLength(2);
    fireEvent.click(links[1]);
    expect(onOpenTrade).toHaveBeenCalledOnce();
  });

  it("load more calls back, disabled while blocked", () => {
    const base: SearchState = {
      ...emptySearch,
      status: "done",
      total: 5,
      ids: ["a", "b"],
      listings: [listing("a", 1)],
    };
    const { onLoadMore } = renderTable(base);
    fireEvent.click(screen.getByText("Load 10 more"));
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("disables load more when rate limited", () => {
    renderTable(
      { ...emptySearch, status: "done", total: 5, ids: ["a", "b"], listings: [listing("a", 1)] },
      true,
    );
    expect((screen.getByText("Load 10 more") as HTMLButtonElement).disabled).toBe(true);
  });

  it("shows zero-results hint and hides load more", () => {
    renderTable({ ...emptySearch, status: "done" });
    expect(screen.getByText(/No results/)).toBeTruthy();
    expect(screen.queryByText("Load 10 more")).toBeNull();
  });

  it("shows retry on network error", () => {
    const { onRetry } = renderTable({
      ...emptySearch,
      status: "error",
      error: { kind: "network", message: "boom" },
    });
    fireEvent.click(screen.getByText("Retry"));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});

describe("formatRelativeTime", () => {
  it("handles missing and invalid input", () => {
    expect(formatRelativeTime(null, NOW, "en")).toBe("");
    expect(formatRelativeTime("nope", NOW, "en")).toBe("");
  });
});
