/** Wire types mirroring Rust serde output (camelCase); see src-tauri/src/commands/*.rs. */

export type AppError =
  | { kind: "rate_limited"; retryAfterSecs: number }
  | { kind: "network"; message: string }
  | { kind: "upstream"; status: number; message: string }
  | { kind: "io"; message: string }
  | { kind: "parse"; message: string };

export type AppLanguage = "en" | "vi";

/** Mirrors Rust `MouseCopyButton`: side button that sends Ctrl+Alt+C to PoE2 (Windows). */
export type MouseCopyButton = "off" | "mouse4" | "mouse5";

export interface Settings {
  league: string;
  language: AppLanguage;
  ninjaTtlMin: number;
  paused: boolean;
  windowPos: { x: number; y: number } | null;
  debug: boolean;
  mouseCopyButton: MouseCopyButton;
}

export interface LoadedSettings {
  settings: Settings;
  recovered: boolean;
}

export interface League {
  id: string;
  text: string;
}

export interface SearchResult {
  queryId: string;
  total: number;
  ids: string[];
}

export interface Listing {
  id: string;
  priceAmount: number | null;
  priceCurrency: string | null;
  indexed: string | null;
}

export interface PriceEntry {
  name: string;
  exalted: number;
  divine: number;
  listingCount: number | null;
  /** Epoch ms of the overview fetch. */
  updatedAt: number;
  stale: boolean;
}

export interface WindowUsage {
  hits: number;
  periodSecs: number;
  max: number;
  used: number;
}

export interface RateLimitState {
  key: string;
  policy: string | null;
  windows: WindowUsage[];
  lockedForSecs: number | null;
}

export interface ItemCopiedEvent {
  text: string;
  ts: number;
}

export interface WatcherStateEvent {
  paused: boolean;
}
