/**
 * Thin adapter over `@tauri-apps/api`. Components/hooks only talk to this
 * interface, so tests can inject a test double while app code uses the real
 * Tauri `invoke` / `listen`.
 */
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type {
  ItemCopiedEvent,
  League,
  Listing,
  LoadedSettings,
  PriceEntry,
  RateLimitState,
  SearchResult,
  Settings,
  WatcherStateEvent,
} from "./tauri-contract-types";

export type Unlisten = () => void;

export interface TauriBridge {
  tradeSearch(league: string, query: unknown): Promise<SearchResult>;
  tradeFetch(queryId: string, ids: string[]): Promise<Listing[]>;
  /** `force` bypasses the 24h league cache (still rate limited in Rust). */
  leaguesList(force?: boolean): Promise<League[]>;
  priceLookup(league: string, category: string, name: string): Promise<PriceEntry | null>;
  getSettings(): Promise<LoadedSettings>;
  /** Rust merges UI edits onto the stored file and returns what was really persisted. */
  saveSettings(settings: Settings): Promise<Settings>;
  setPaused(paused: boolean): Promise<void>;
  getPaused(): Promise<boolean>;
  /** Opens the official trade2 search page for this query in the OS default browser (URL built in Rust). */
  openTradeSearch(league: string, queryId: string): Promise<void>;
  /** Hands keyboard focus back to the PoE2 window (Windows; no-op elsewhere). */
  focusGameWindow(): Promise<void>;
  onItemCopied(cb: (e: ItemCopiedEvent) => void): Promise<Unlisten>;
  onWatcherState(cb: (e: WatcherStateEvent) => void): Promise<Unlisten>;
  /** Payload is the full limiter snapshot: one entry per key (Rust sends a JSON array). */
  onRateLimitState(cb: (states: RateLimitState[]) => void): Promise<Unlisten>;
}

export const realBridge: TauriBridge = {
  tradeSearch: (league, query) => invoke("trade_search", { league, query }),
  tradeFetch: (queryId, ids) => invoke("trade_fetch", { queryId, ids }),
  leaguesList: (force = false) => invoke("leagues_list", { force }),
  priceLookup: (league, category, name) => invoke("price_lookup", { league, category, name }),
  getSettings: () => invoke("get_settings"),
  saveSettings: (settings) => invoke("save_settings", { settings }),
  setPaused: (paused) => invoke("set_paused", { paused }),
  getPaused: () => invoke("get_paused"),
  openTradeSearch: (league, queryId) => invoke("open_trade_search", { league, queryId }),
  focusGameWindow: () => invoke("focus_game_window"),
  onItemCopied: (cb) => listen<ItemCopiedEvent>("item-copied", (e) => cb(e.payload)),
  onWatcherState: (cb) => listen<WatcherStateEvent>("watcher-state", (e) => cb(e.payload)),
  onRateLimitState: (cb) => listen<RateLimitState[]>("rate-limit-state", (e) => cb(e.payload)),
};
