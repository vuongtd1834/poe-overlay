/** search -> fetch(first 10) -> load more (1 fetch per 10). Stale responses dropped via seq. */
import { useCallback, useRef, type Dispatch, type MutableRefObject } from "react";
import { buildTradeQuery } from "../trade-query";
import type { Action, AppState } from "./app-state-reducer";
import type { TauriBridge } from "./tauri-bridge";
import { isSupersededError, toUiError } from "./ui-error";

export const PAGE_SIZE = 10;

export function useTradeSearch(
  bridge: TauriBridge,
  state: AppState,
  dispatch: Dispatch<Action>,
  seqRef: MutableRefObject<number>,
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
    const seq = ++seqRef.current;
    dispatch({
      type: "search",
      patch: { status: "loading", ids: [], listings: [], total: 0, queryId: "", error: null },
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
      if (seq === seqRef.current) fail(e, false);
    }
  }, [bridge, dispatch, fail, seqRef]);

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

  return { search, loadMore };
}
