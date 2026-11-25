# Phase 03 — Rust trade-client (search/fetch/leagues) + cache + wiremock tests

## Context Links
- Spec §6 (data flow), §7 (contracts), §9 (errors)
- EE2 reference: renderer/src/web/price-check/trade/{pathofexile-trade.ts, trade-api.ts, common.ts, Cache.ts}
- Phase 02 limiter

## Overview
- Priority: P1 | Status: completed | Effort: 6h
- reqwest client w/ UA `poe-filter-local/<CARGO_PKG_VERSION>`, 10s timeout, base URL injectable (wiremock). Commands `trade_search`, `trade_fetch`, `leagues_list`. Query-hash cache TTL 3 min.

## Key Insights
- Endpoints: `POST https://www.pathofexile.com/api/trade2/search/poe2/{league}`; `GET /api/trade2/fetch/{ids,max10}?query={id}&realm=poe2`; leagues: `GET /api/trade2/data/leagues` (verify shape vs EE2 trade-api.ts at impl).
- League must be URL-encoded (spaces e.g. "Rise of the Abyssal").
- Cache key = sha256(league + canonical query JSON). Cache hit = 0 requests (spec request cost).
- Fetch ids capped at 10 server-side; reject >10 client-side.

## Requirements
- Functional: search -> `{queryId,total,ids}` (keep all ids for "load more"); fetch -> `Listing[]` {id, priceAmount, priceCurrency, accountName? (omit if not needed — show only price/listed), indexed, itemText?}; leagues cached 24h in memory + disk.
- Errors: 429 -> RateLimited (lock via limiter); 400 -> Upstream w/ GGG `error.message`; 5xx/timeout -> Network/Upstream; bad JSON -> Parse.
- Non-functional: no retries; cancellation via limiter gate; no request logging of bodies except debug mode.

## Architecture
```
src-tauri/src/trade/
  mod.rs
  trade_http_client.rs     // reqwest Client builder (UA, timeout, rustls), base_url
  trade_search.rs          // search fn: cache -> gate(search) -> POST -> on_response -> map
  trade_fetch.rs           // fetch fn: gate(fetch) -> GET -> map listings
  trade_leagues.rs         // leagues fn, 24h cache, filter realm=poe2
  trade_response_types.rs  // serde structs for GGG JSON (search/fetch/leagues)
  query_result_cache.rs    // HashMap<hash,(ts,SearchResult)> TTL 3m, injected clock
  upstream_error_mapper.rs // status/body -> AppError
src-tauri/src/commands/trade_commands.rs  // #[tauri::command] wrappers, emit rate-limit-state
src-tauri/tests/trade_client_wiremock_tests.rs
```
State: `AppState { limiter, trade, cache }` managed via `tauri::Manager::manage`.

## Related Code Files
Create: files above. Modify: `lib.rs` (manage state, register commands), `commands/mod.rs`, `Cargo.toml` (reqwest rustls-tls json, sha2, urlencoding; dev: wiremock, tokio test-util, tempfile).

## Implementation Steps
1. Response types from EE2 `trade-api.ts`/`pathofexile-trade.ts` (fields: `id,total,result`; fetch `result[].listing.price{amount,currency}`, `listing.indexed`, `item`).
2. HTTP client builder w/ UA + timeout; base_url param (prod constant, test = wiremock uri).
3. search: canonicalize query (serde_json Value sorted keys) -> hash -> cache -> limiter -> POST -> `on_response(headers,status)` ALWAYS (also on error) -> map.
4. fetch: validate 1..=10 ids -> limiter -> GET -> on_response -> map.
5. leagues: limiter(data) -> GET -> filter poe2 realm -> cache 24h disk (`leagues.json`).
6. Error mapper per spec §9.
7. Tauri commands + emit `rate-limit-state` after every on_response.
8. wiremock tests: happy path search+fetch = exactly 2 hits; cache hit = 0 hits; 429 + Retry-After -> RateLimited and next call blocked without hitting server; restricted state -> lock; 400 msg propagated; timeout (delay > test timeout) -> Network; missing headers -> default 1/2s; >10 ids rejected.
9. Verify CSP still has no remote hosts (grep test or CI step `! grep pathofexile tauri.conf.json`).

## Todo List
- [x] response types
- [x] http client builder (UA, timeout)
- [x] search + cache
- [x] fetch
- [x] leagues + 24h cache
- [x] error mapper
- [x] tauri commands + event emit
- [x] wiremock integration tests
- [x] CSP/capabilities assertion (cargo test reading tauri.conf.json + capabilities; runs in CI via `cargo test`)

## Success Criteria
- wiremock suite green; request counts asserted (search+fetch=2, cache=0).
- After 429, zero further mock hits until lock expiry.

## Risk Assessment
- trade2 JSON shape drift -> serde `#[serde(default)]` for optional fields, Parse error not panic.
- GGG may require specific headers (Origin/Content-Type) -> mirror EE2 minimal headers; never spoof browser UA.

## Security Considerations
- No cookie jar, no POESESSID; reqwest `cookie_store(false)`.
- HTTPS only (rustls); base_url override compiled only under `cfg(test)` or debug.

## Next Steps
- Phase 08 calls commands; phase 06 may reuse `trade_http_client` builder pattern.

## Implementation Notes (completed 2026-11-25; updated 2026-11-26)
- Deviations: shared `http_client.rs` (no `trade_http_client.rs`); limiter buckets keyed by endpoint kind; Listing omits itemText/accountName; gate `Cancelled` maps to Network "request superseded".
- Post-review: stale leagues fallback added (M4, L-N5); gate waits capped at 4s -> `RateLimited{secs}` (H2); monotonic buckets (M1).
- trade2 leagues + filter ids live-verified 2026-11-26.
