/** Single reducer for all UI state (no Redux/Zustand; YAGNI). */
import type { ParsedItem } from "../parser";
import type { FilterNumeric, FilterPreset, PriceRoute, StatFilter } from "../trade-query";
import type { LeagueSwitchNotice } from "./league-validation";
import type {
  AppError,
  League,
  Listing,
  PriceEntry,
  RateLimitState,
  Settings,
} from "./tauri-contract-types";

export type UiError =
  | AppError
  | { kind: "unknown"; message: string }
  /** UI-only: opening the trade site in the browser failed (never retried). */
  | { kind: "open_browser"; message: string };

export type PriceState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; entry: PriceEntry | null }
  | { status: "error"; error: UiError };

export interface SearchState {
  status: "idle" | "loading" | "loadingMore" | "done" | "error";
  queryId: string;
  /** League the query was created in; the web link must use it even if settings change later. */
  league: string;
  ids: string[];
  total: number;
  listings: Listing[];
  error: UiError | null;
}

export interface CurrentItem {
  rawText: string;
  item: ParsedItem;
  route: PriceRoute;
  preset: FilterPreset;
  /** Aggregator-routed items hide the filter panel until the user asks for trade search. */
  showFilters: boolean;
}

export interface ParseFailure {
  rawText: string;
  code: string;
  message: string;
}

export interface AppState {
  gameData: "loading" | "ready" | "error";
  settings: Settings | null;
  settingsRecovered: boolean;
  leagues: League[];
  /** Saved league ended and was replaced automatically; shown until dismissed. */
  leagueNotice: LeagueSwitchNotice | null;
  paused: boolean;
  limits: Record<string, RateLimitState>;
  limitsReceivedAt: number;
  current: CurrentItem | null;
  parseFailure: ParseFailure | null;
  price: PriceState;
  search: SearchState;
}

export const emptySearch: SearchState = {
  status: "idle",
  queryId: "",
  league: "",
  ids: [],
  total: 0,
  listings: [],
  error: null,
};

export const initialState: AppState = {
  gameData: "loading",
  settings: null,
  settingsRecovered: false,
  leagues: [],
  leagueNotice: null,
  paused: false,
  limits: {},
  limitsReceivedAt: 0,
  current: null,
  parseFailure: null,
  price: { status: "idle" },
  search: emptySearch,
};

export type Action =
  | { type: "gameData"; status: AppState["gameData"] }
  | { type: "settings"; settings: Settings; recovered?: boolean }
  | { type: "dismissRecovered" }
  | { type: "leagues"; leagues: League[] }
  | { type: "leagueNotice"; notice: LeagueSwitchNotice | null }
  | { type: "paused"; paused: boolean }
  /** Full snapshot from Rust; replaces the map so vanished buckets disappear. */
  | { type: "limits"; states: RateLimitState[]; at: number }
  | { type: "itemParsed"; current: CurrentItem }
  | { type: "parseFailed"; failure: ParseFailure }
  | { type: "price"; price: PriceState }
  | { type: "showFilters" }
  | { type: "stat"; index: number; patch: Partial<StatFilter> }
  | { type: "itemFilter"; key: ItemNumericKey; patch: Partial<FilterNumeric> }
  | { type: "search"; patch: Partial<SearchState> };

/** FilterNumeric-typed keys of ItemFilters shown in the panel. */
export const ITEM_NUMERIC_KEYS = [
  "itemLevel",
  "quality",
  "gemLevel",
  "mapTier",
  "areaLevel",
  "stackSize",
] as const;
export type ItemNumericKey = (typeof ITEM_NUMERIC_KEYS)[number];

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case "gameData":
      return { ...state, gameData: action.status };
    case "settings":
      return {
        ...state,
        settings: action.settings,
        settingsRecovered: action.recovered ?? state.settingsRecovered,
      };
    case "dismissRecovered":
      return { ...state, settingsRecovered: false };
    case "leagues":
      return { ...state, leagues: action.leagues };
    case "leagueNotice":
      return { ...state, leagueNotice: action.notice };
    case "paused":
      return { ...state, paused: action.paused };
    case "limits":
      return {
        ...state,
        limits: Object.fromEntries(action.states.map((s) => [s.key, s])),
        limitsReceivedAt: action.at,
      };
    case "itemParsed":
      // New item always resets previous price + results.
      return {
        ...state,
        current: action.current,
        parseFailure: null,
        price: { status: "idle" },
        search: emptySearch,
      };
    case "parseFailed":
      return {
        ...state,
        current: null,
        parseFailure: action.failure,
        price: { status: "idle" },
        search: emptySearch,
      };
    case "price":
      return { ...state, price: action.price };
    case "showFilters":
      return state.current ? { ...state, current: { ...state.current, showFilters: true } } : state;
    case "stat":
      return withPreset(state, (p) => ({
        ...p,
        stats: p.stats.map((s, i) => (i === action.index ? { ...s, ...action.patch } : s)),
      }));
    case "itemFilter":
      return withPreset(state, (p) => {
        const cur = p.filters[action.key];
        if (!cur) return p;
        return { ...p, filters: { ...p.filters, [action.key]: { ...cur, ...action.patch } } };
      });
    case "search":
      return { ...state, search: { ...state.search, ...action.patch } };
  }
}

function withPreset(state: AppState, fn: (p: FilterPreset) => FilterPreset): AppState {
  if (!state.current) return state;
  return { ...state, current: { ...state.current, preset: fn(state.current.preset) } };
}
