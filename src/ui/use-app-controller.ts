/** Wires bridge events/commands to the reducer: bootstrap, item-copied pipeline, settings, pause. */
import { useCallback, useEffect, useReducer, useRef } from "react";
import { initGameData } from "../assets/data";
import { initI18n } from "../i18n/i18n-init";
import { parseItem } from "../parser";
import { createDefaultPreset, routePriceSource } from "../trade-query";
import { initialState, reducer } from "./app-state-reducer";
import type { TauriBridge } from "./tauri-bridge";
import type { Settings } from "./tauri-contract-types";
import { replacementLeague } from "./league-validation";
import { toUiError } from "./ui-error";
import { useTradeSearch } from "./use-trade-search";

export interface ControllerOptions {
  /** Defaults to `initGameData()` (fetches public/data/en in the webview). */
  loadGameData?: () => Promise<void>;
}

export function useAppController(bridge: TauriBridge, opts: ControllerOptions = {}) {
  const [state, dispatch] = useReducer(reducer, initialState);
  const seqRef = useRef(0);
  const settingsRef = useRef<Settings | null>(null);
  settingsRef.current = state.settings;
  const loadData = opts.loadGameData ?? initGameData;
  const dataReady = useRef<Promise<void> | null>(null);
  dataReady.current ??= loadData();

  /**
   * Fetch leagues; when the saved league is empty or no longer listed (it ended), save
   * `leagues[0]` instead. Resolves `true` when the league was switched.
   */
  const loadLeagues = useCallback(
    async (force = false): Promise<boolean> => {
      try {
        const leagues = await bridge.leaguesList(force);
        dispatch({ type: "leagues", leagues });
        const s = settingsRef.current;
        const next = s ? replacementLeague(s.league, leagues) : null;
        if (!s || !next) return false;
        // Rust merges onto the stored file, so windowPos/paused cannot be clobbered here.
        const saved = await bridge.saveSettings({ ...s, league: next });
        settingsRef.current = saved;
        dispatch({ type: "settings", settings: saved });
        if (s.league) {
          dispatch({ type: "leagueNotice", notice: { from: s.league, to: saved.league } });
        }
        return true;
      } catch {
        /* leagues are optional; Settings shows empty list and user can retry */
        return false;
      }
    },
    [bridge],
  );
  /** Settings "Reload", and after a search 400 (trade2's answer for an ended league). */
  const reloadLeagues = useCallback(() => loadLeagues(true), [loadLeagues]);

  const trade = useTradeSearch(bridge, state, dispatch, seqRef, reloadLeagues);

  const handleCopied = useCallback(
    async (text: string) => {
      const seq = ++seqRef.current;
      try {
        await dataReady.current;
      } catch {
        return;
      }
      if (seq !== seqRef.current) return;
      const league = settingsRef.current?.league ?? "";
      const res = parseItem(text);
      if (!res.ok) {
        dispatch({
          type: "parseFailed",
          failure: { rawText: text, code: res.error.code, message: res.error.message },
        });
        return;
      }
      const item = res.value;
      const route = routePriceSource(item);
      dispatch({
        type: "itemParsed",
        current: {
          rawText: text,
          item,
          route,
          preset: createDefaultPreset(item, { league }),
          showFilters: route.source !== "aggregator",
        },
      });
      if (route.source === "trade" || !league) return;
      dispatch({ type: "price", price: { status: "loading" } });
      try {
        const entry = await bridge.priceLookup(league, route.categoryKey, route.lookupName);
        if (seq === seqRef.current) dispatch({ type: "price", price: { status: "done", entry } });
      } catch (e) {
        if (seq === seqRef.current)
          dispatch({ type: "price", price: { status: "error", error: toUiError(e) } });
      }
    },
    [bridge],
  );

  useEffect(() => {
    let alive = true;
    const unlisten: Array<() => void> = [];
    const track = (p: Promise<() => void>) =>
      p.then((u) => (alive ? unlisten.push(u) : u())).catch(() => {});
    dataReady.current!.then(
      () => alive && dispatch({ type: "gameData", status: "ready" }),
      () => alive && dispatch({ type: "gameData", status: "error" }),
    );
    track(bridge.onItemCopied((e) => void handleCopied(e.text)));
    track(bridge.onWatcherState((e) => dispatch({ type: "paused", paused: e.paused })));
    track(
      bridge.onRateLimitState((states) => {
        // Defensive: a malformed payload must never reach the reducer/renderer.
        if (Array.isArray(states)) dispatch({ type: "limits", states, at: Date.now() });
      }),
    );
    void (async () => {
      try {
        const loaded = await bridge.getSettings();
        if (!alive) return;
        initI18n(loaded.settings.language);
        settingsRef.current = loaded.settings;
        dispatch({ type: "settings", settings: loaded.settings, recovered: loaded.recovered });
        dispatch({ type: "paused", paused: await bridge.getPaused() });
      } catch {
        /* defaults stay; UI still usable */
      }
      if (alive) await loadLeagues();
    })();
    return () => {
      alive = false;
      unlisten.forEach((u) => u());
    };
  }, [bridge, handleCopied, loadLeagues]);

  const togglePause = useCallback(async () => {
    const next = !state.paused;
    dispatch({ type: "paused", paused: next });
    try {
      await bridge.setPaused(next);
    } catch {
      dispatch({ type: "paused", paused: !next });
    }
  }, [bridge, state.paused]);

  const saveSettings = useCallback(
    async (s: Settings) => {
      // Rust merges onto the stored file (keeps windowPos/paused) and clamps values.
      const saved = await bridge.saveSettings(s);
      dispatch({ type: "settings", settings: saved });
      initI18n(saved.language);
    },
    [bridge],
  );

  return { state, dispatch, ...trade, togglePause, saveSettings, reloadLeagues };
}
