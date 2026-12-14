/** Test double for the TauriBridge adapter (app code uses the real one). */
import { vi } from "vitest";
import type { TauriBridge } from "../tauri-bridge";
import type {
  ItemCopiedEvent,
  RateLimitState,
  Settings,
  WatcherStateEvent,
} from "../tauri-contract-types";

export const defaultSettings: Settings = {
  league: "Test League",
  language: "en",
  ninjaTtlMin: 45,
  paused: false,
  windowPos: null,
  debug: false,
  mouseCopyButton: "off",
};

export function createFakeBridge(overrides: Partial<TauriBridge> = {}) {
  let copied: (e: ItemCopiedEvent) => void = () => {};
  let watcher: (e: WatcherStateEvent) => void = () => {};
  let limit: (e: RateLimitState[]) => void = () => {};
  const bridge: TauriBridge = {
    tradeSearch: vi.fn(async () => ({ queryId: "q1", total: 25, ids: ids(25) })),
    tradeFetch: vi.fn(async (_q: string, want: string[]) =>
      want.map((id) => ({
        id,
        priceAmount: 5,
        priceCurrency: "exalted",
        indexed: new Date(Date.now() - 3_600_000).toISOString(),
      })),
    ),
    leaguesList: vi.fn(async () => [{ id: "Test League", text: "Test League" }]),
    priceLookup: vi.fn(async () => null),
    getSettings: vi.fn(async () => ({ settings: defaultSettings, recovered: false })),
    saveSettings: vi.fn(async (s: Settings) => s),
    setPaused: vi.fn(async () => {}),
    getPaused: vi.fn(async () => false),
    openTradeSearch: vi.fn(async () => {}),
    focusGameWindow: vi.fn(async () => {}),
    onItemCopied: vi.fn(async (cb) => ((copied = cb), () => {})),
    onWatcherState: vi.fn(async (cb) => ((watcher = cb), () => {})),
    onRateLimitState: vi.fn(async (cb) => ((limit = cb), () => {})),
    ...overrides,
  };
  return {
    bridge,
    emitCopied: (text: string) => copied({ text, ts: Date.now() }),
    emitWatcher: (paused: boolean) => watcher({ paused }),
    /** Mirrors Rust: the event payload is always an ARRAY of limiter states. */
    emitLimit: (...states: RateLimitState[]) => limit(states),
    /** Raw payload (to test malformed events). */
    emitRaw: (payload: unknown) => limit(payload as RateLimitState[]),
  };
}

export const ids = (n: number) => Array.from({ length: n }, (_, i) => `id${i}`);
