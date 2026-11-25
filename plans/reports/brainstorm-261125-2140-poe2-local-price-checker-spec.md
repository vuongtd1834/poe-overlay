# Design Spec — PoE2 Local Price Checker (EE2-like, low ban risk)

- Date: 2026-11-25
- Status: Draft — awaiting user review
- Reference: https://github.com/kvan7/Exiled-Exchange-2 (MIT)

## 1. Problem & Goals

Need personal PoE2 price-check tool like Exiled Exchange 2 (EE2), local only, **minimize ban/rate-limit risk** to max.

**Goals**
- Price-check items copied from PoE2 (Windows client, EN language).
- UI separate window, prefer 2nd monitor, fallback primary.
- UI labels EN/VI. Item text not translated.
- Zero interaction with game process/input. Minimal requests to GGG.

**Non-goals (MVP)**: overlay, hotkey/input injection, chat/hideout macros, auto-whisper, POESESSID/login, price history, bulk exchange, pseudo stats, loot filter, Linux/Mac release.

## 2. User Stories

1. As player, I press Ctrl+C / Ctrl+Alt+C on currency/unique/gem → see price on monitor 2 instantly.
2. As player, I copy rare/magic/waystone/jewel → see parsed mods with pre-ticked filters, adjust, press Search → see 10 cheapest listings + total.
3. As player, I pause watcher so copying items while trading doesn't trigger anything.
4. As player, I see rate-limit status/countdown so I never hit GGG penalty.
5. As player, I switch UI language EN/VI, pick league.

## 3. Decisions (from brainstorm)

| # | Decision | Choice |
|---|----------|--------|
| D1 | Scope | Price check only |
| D2 | Platform/display | Game on Windows; UI window on monitor 2, fallback primary; no overlay |
| D3 | i18n | UI labels EN/VI (react-i18next); item text untouched; EN game client only |
| D4 | Trigger | Clipboard watch (user presses Ctrl+C itself) + pause toggle + dedupe |
| D5 | Price source | Hybrid: aggregator (poe.ninja, cached) for currency/unique/gem; official trade2 API for rest |
| D6 | Auth | No POESESSID ever; anonymous, IP-based limit only |
| D7 | Stack | Tauri 2 (Rust backend) + React + TS; parser TS ported from EE2 |
| D8 | MVP item scope | Currency, unique, gem (aggregator) + rare/magic/waystone/jewel (trade, manual Search with filter panel) |

## 4. Evaluated Approaches (summary)

- Trigger: clipboard watch (chosen, 0 game contact) vs EE2 hotkey+SendInput (needs global hook, slightly higher risk).
- Price source: trade-only (burns limit) vs hybrid (chosen, ~60–80% fewer GGG calls) vs aggregator-only (no rares).
- Stack: Electron+Vue (max EE2 reuse, heavy RAM) vs Tauri+React (chosen, light, Rust for limiter) vs parser in Rust (rewrite cost).

## 5. Architecture

```
Rust backend (src-tauri)                      React frontend (src)
- clipboard-watcher  --event item-copied-->   - item-parser (TS, from EE2)
- trade-client + rate-limiter <--command--    - query-builder (TS)
- price-provider (aggregator, disk cache)     - PricePanel / FilterPanel / ListingTable
- window-placement                            - Settings (league, lang, TTL, pause)
- settings-store (%APPDATA% JSON)             - i18n EN/VI
Outbound HTTP: pathofexile.com/api/trade2 (anonymous) | poe.ninja/poe2/api/economy
```

**Hard anti-ban rules (enforced in code)**
1. No keyboard/mouse hook, no SendInput, no reading game process/memory/Client.txt, no admin rights.
2. All GGG requests go through Rust `rate-limiter`. Frontend cannot reach pathofexile.com (Tauri CSP + capabilities deny; HTTP only in Rust).
3. No POESESSID field/storage anywhere.
4. Identifying User-Agent: `<app-name>/<version>` (no personal info).
5. No auto-retry after 429; no background/preload trade calls; 1 user click = max 2 GGG requests.

### Components

| Component | Lang | Responsibility |
|---|---|---|
| clipboard-watcher | Rust | Poll 250ms; emit only if text starts `Item Class:` + hash differs (5s dedupe) + not paused. Never logs/stores non-item text |
| rate-limiter | Rust | Per-policy buckets, header-driven, 70% margin, penalty lock persisted to disk |
| trade-client | Rust | search/fetch/leagues/data endpoints; result cache by query hash (TTL 3 min); timeout 10s |
| price-provider | Rust | `PriceProvider` trait; impl poe.ninja (primary), poe2scout (fallback, after endpoint verified). Lazy per-overview fetch, disk cache TTL 45 min, stale fallback |
| window-placement | Rust | Pure fn `pick_monitor(monitors, saved_pos)`; prefer non-primary; validate saved pos |
| settings-store | Rust | JSON in `%APPDATA%/<app>/settings.json`; corrupt → `.bak` + defaults |
| item-parser | TS | Text → `ParsedItem`; port EE2 parser + bundled stat data (keep MIT notice) |
| query-builder | TS | `ParsedItem` + filters → trade2 query JSON |
| UI | React | PricePanel, FilterPanel, ListingTable, RateLimitBadge, PauseToggle, Settings |

## 6. Data Flow

1. User Ctrl+C in game → game writes clipboard.
2. Watcher filters/dedupes → event `item-copied {text, ts}`.
3. Frontend `parseItem(text)`:
   - currency/unique/gem → `price_lookup` → show price (0 GGG req) + optional "Search trade" button.
   - rare/magic/waystone/jewel/rolled unique → FilterPanel (heuristic pre-ticks). **No API call until user clicks Search.**
4. Search → `buildQuery` → `trade_search` (Rust): cache check → limiter(search) → `POST /api/trade2/search/poe2/{league}` → limiter(fetch) → `GET /api/trade2/fetch/{first10}?query={id}&realm=poe2`.
5. ListingTable shows price/amount/listed-time + total. "Load 10 more" = 1 fetch request.
6. Newer item copied → pending queued request cancelled.

**Request cost**: aggregator item 0; rare search 2; load more 1; repeat query <3 min 0.

## 7. Interface Contracts (Tauri)

Events (Rust → React)
```ts
"item-copied"      { text: string; ts: number }
"rate-limit-state" { policy: string; used: number; max: number; windowSec: number; blockedUntil?: number }
"watcher-state"    { paused: boolean }
```
Commands (React → Rust)
```ts
trade_search(league: string, query: TradeQuery) -> { queryId: string; total: number; ids: string[] }
trade_fetch(queryId: string, ids: string[])      -> Listing[]   // max 10 ids
price_lookup(league: string, category: string, name: string) -> PriceEntry | null
leagues_list()                                   -> League[]    // cache 24h
set_paused(paused: boolean)                      -> void
get_settings() / save_settings(s: Settings)      -> Settings
```
Errors
```ts
type AppError =
  | { kind: "RateLimited"; retryAfterSec: number }
  | { kind: "Network"; message: string }
  | { kind: "Upstream"; status: number; message: string }
  | { kind: "Parse"; message: string }
```

## 8. Rate Limiting Strategy

GGG headers: `X-Rate-Limit-Policy`, `X-Rate-Limit-Rules`, `X-Rate-Limit-Ip` (`hits:period:penalty,...`), `X-Rate-Limit-Ip-State` (`used:period:restricted,...`), `Retry-After`.

1. Separate bucket per policy (search vs fetch vs data).
2. Learn limits from headers; before first response default 1 req / 2s.
3. Use ≤70% of every window (floor, min 1).
4. Client-side sliding window of timestamps + resync from `-State` after each response (covers browser trade usage on same IP).
5. 429 or `restricted>0` → lock policy until expiry, persist lock, UI countdown, disable Search. No auto-retry.
6. Queue depth 1 per policy; newer request replaces older.
7. Static data (`/api/trade2/data/*`) bundled; manual "Update data" button only, via limiter.

Aggregator: lazy per overview, TTL 45 min disk cache, max 1 concurrent request, stale cache on error, never preload all.

## 9. Error Handling & Edge Cases

| Area | Case | Behavior |
|---|---|---|
| Clipboard | Non-item text | Ignore silently, never log |
| Clipboard | Same item <5s / clipboard locked | Ignore / retry next tick |
| Parser | Ctrl+C (no advanced info) | Parse; hint "use Ctrl+Alt+C" |
| Parser | Unmapped mod | Show disabled with "unrecognized" label; suggest data update |
| Parser | Non-EN client | Clear error "EN client only" |
| Parser | Exception | Boundary catch; "can't read item" + copy-raw button |
| Trade | 429 / restricted | Lock + countdown, no retry |
| Trade | At margin | Queue with ETA, cancellable |
| Trade | 400 | Show GGG message |
| Trade | 5xx / timeout 10s | Error + manual retry (through limiter) |
| Trade | 0 results | Suggest loosening filters |
| Trade | League gone | Refresh leagues, fallback default, notify |
| Trade | Missing limit headers | Safe default 1/2s |
| Aggregator | Down / schema change / bad JSON | Keep old cache, label stale; else offer trade search |
| Window | Monitor 2 removed / saved pos off-screen | Re-run `pick_monitor`, fallback primary |
| Settings | Corrupt file | Rename `.bak`, defaults, notify |

Logging: `%APPDATA%/<app>/logs`, rotate 5MB. Item text logged only on parse error when debug mode on.

## 10. Testing Strategy

- **Vitest**: parser fixtures (real item texts: rare, unique, gem, currency, waystone, jewel, corrupted, unidentified, Ctrl+C vs Ctrl+Alt+C) snapshot; query-builder snapshots; i18n key parity EN↔VI.
- **cargo test**: rate-limiter with injected clock (header parse, sliding window, 70% margin, 429 lock, persist/restore, cancel, per-policy); `should_emit` pure fn; price-provider parse/TTL/stale; `pick_monitor`.
- **Integration**: `wiremock-rs` local server emulating GGG headers/429 — real app logic runs end-to-end against it.
- **Never** call real GGG/poe.ninja in automated tests.
- **Manual smoke (Windows)** checklist in `docs/`: currency 0 req; rare 0 req until Search then exactly 2; 6 rapid Searches → client blocks, zero server 429; monitor unplug fallback; EN/VI toggle; pause works.
- **CI**: ubuntu — lint, vitest, cargo test, clippy. windows-latest — release build on tag.

## 11. Implementation Considerations & Risks

| Risk | Impact | Mitigation |
|---|---|---|
| poe.ninja undocumented PoE2 endpoints change / block clients | Lose cheap prices | `PriceProvider` trait, stale cache, poe2scout fallback, low call volume |
| Stat data drifts each patch/league | Mods unmapped | Bundle EE2 data pipeline output; manual update button; unmapped mods visible not silent |
| EE2 parser coupled to Vue/its store | Port effort | Port only pure parser + data modules; MIT notice kept |
| Dev on Linux, target Windows | Platform bugs (clipboard, monitors) | Windows CI build + manual smoke on Windows |
| GGG changes trade2 API/limits | Breakage | Header-driven limiter, no hard-coded limits |
| GGG ToS changes on 3rd-party tools | Policy risk | App design already minimal (no input, no process access); monitor announcements |

## 12. Success Criteria

- Currency/unique/gem price shown <500ms with 0 GGG requests (cache warm).
- Rare search shows listings in <3s under normal limits.
- Zero server-side 429 during normal and stress (rapid click) use.
- No input hook/injection or process access present in code (verified by review).
- All UI labels present in EN and VI.
- Window opens on monitor 2 when present, else primary.

## 13. Next Steps

1. `/plan` from this spec (phases: scaffold Tauri+React → Rust limiter/trade-client → port parser/data → aggregator provider → UI + i18n → window placement → tests/CI → Windows smoke).
2. Verify poe.ninja PoE2 overview endpoints + poe2scout API before price-provider phase.
3. Inspect EE2 repo layout to pick exact parser/data files to port.

## Unresolved Questions

- App name (used in User-Agent, %APPDATA% dir)? Default: keep `poe-filter-local`?
- poe2scout public API existence/shape — unverified.
- Pre-tick heuristic for rare mods: copy EE2 defaults or simpler rule (e.g. tick all explicit mods at 90% of roll)? Default: EE2 defaults.
- Currency display unit (Exalted vs Divine auto-switch threshold)? Default: auto, show both.
