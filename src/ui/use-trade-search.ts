/** search -> fetch(first 10) -> load more (1 fetch per 10). Stale responses dropped via seq.
 *  openTrade opens the same query on the trade website (no request from the app itself).
 *  A 400 on search first re-validates the league (ended leagues answer 400 "Invalid query"). */
import { useCallback, useRef, type Dispatch, type MutableRefObject } from "react";
import { buildTradeQuery } from "../trade-query";
import { emptySearch, type Action, type AppState } from "./app-state-reducer";
import type { TauriBridge } from "./tauri-bridge";
import { isSupersededError, toUiError } from "./ui-error";

export const PAGE_SIZE = 10;

export function useTradeSearch(
  bridge: TauriBridge,
  state: AppState,
  dispatch: Dispatch<Action>,
  seqRef: MutableRefObject<number>,
  /** Refreshes leagues; resolves `true` if the saved league had ended and was replaced. */
  revalidateLeague?: () => Promise<boolean>,
) {
  const stateRef = useRef(state);
  stateRef.current = state;

  const fail = useCallback(
    (e: unknown, keepListings: boolean) => {
      const err = toUiError(e);
      if (isSupersededError(err)) return;
      dispatch({
        type: "search",
        patch: { status: keepListings ? "done" : "error", error: err },
      });
    },
    [dispatch],
  );

  const search = useCallback(async () => {
    const { current, settings } = stateRef.current;
    // No league -> guaranteed 404 that would burn a search slot; never send.
    if (!current || !settings?.league) return;
    // Clicking Search focused our window; give focus back to the game so the next
    // Ctrl+Alt+C / mouse copy button reaches PoE2 instead of us. Best effort.
    bridge.focusGameWindow().catch(() => {});
    const seq = ++seqRef.current;
    dispatch({
      type: "search",
      patch: {
        status: "loading",
        ids: [],
        listings: [],
        total: 0,
        queryId: "",
        league: settings.league,
        error: null,
      },
    });
    try {
      const query = buildTradeQuery(current.item, current.preset);
      const res = await bridge.tradeSearch(settings.league, query);
      if (seq !== seqRef.current) return;
      dispatch({
        type: "search",
        patch: { queryId: res.queryId, ids: res.ids, total: res.total },
      });
      const first = res.ids.slice(0, PAGE_SIZE);
      const listings = first.length ? await bridge.tradeFetch(res.queryId, first) : [];
      if (seq !== seqRef.current) return;
      dispatch({ type: "search", patch: { status: "done", listings } });
    } catch (e) {
      if (seq !== seqRef.current) return;
      const err = toUiError(e);
      const badRequest = err.kind === "upstream" && err.status === 400;
      if (badRequest && revalidateLeague && (await revalidateLeague())) {
        // The league notice banner explains it; drop the misleading "bad filters" error.
        if (seq === seqRef.current) dispatch({ type: "search", patch: emptySearch });
        return;
      }
      if (seq === seqRef.current) fail(e, false);
    }
  }, [bridge, dispatch, fail, seqRef, revalidateLeague]);

  const loadMore = useCallback(async () => {
    const { search: s } = stateRef.current;
    const next = s.ids.slice(s.listings.length, s.listings.length + PAGE_SIZE);
    if (!next.length) return;
    const seq = seqRef.current;
    dispatch({ type: "search", patch: { status: "loadingMore", error: null } });
    try {
      const more = await bridge.tradeFetch(s.queryId, next);
      if (seq !== seqRef.current) return;
      dispatch({
        type: "search",
        patch: { status: "done", listings: [...stateRef.current.search.listings, ...more] },
      });
    } catch (e) {
      if (seq === seqRef.current) fail(e, true);
    }
  }, [bridge, dispatch, fail, seqRef]);

  /**
   * Opens the current query on the official trade site. Failure only sets a non-retryable
   * `open_browser` banner; status/listings are untouched (a load more may be in flight).
   */
  const openTrade = useCallback(async () => {
    const { queryId, league } = stateRef.current.search;
    if (!queryId || !league) return;
    try {
      await bridge.openTradeSearch(league, queryId);
    } catch (e) {
      const err = toUiError(e);
      const message = "message" in err ? err.message : "";
      dispatch({ type: "search", patch: { error: { kind: "open_browser", message } } });
    }
  }, [bridge, dispatch]);

  return { search, loadMore, openTrade };
}
