# Phases 02+03 implementation report
Status: both completed (not committed). fmt --check, clippy --all-targets -D warnings, cargo test: green.

Files (src-tauri): http_client.rs; rate_limit/{mod,clock,header_parser,policy_bucket,lock_persistence,rate_limit_state_event,async_gate}.rs; trade/{mod,trade_search,trade_fetch,trade_leagues,trade_response_types,query_result_cache,upstream_error_mapper}.rs; commands/trade_commands.rs; tests/{rate_limiter_tests,trade_client_wiremock_tests}.rs. Shared edits (append-only): Cargo.toml (tokio, reqwest rustls, sha2, urlencoding; dev wiremock, tempfile, tokio test-util), lib.rs (pub mod http_client/rate_limit/trade, manage TradeState in setup, 3 commands), commands/mod.rs.
Tests: rate_limit unit (parser 3, bucket 7, persistence 2) + trade unit (cache 2, mapper 2) + http_client 1; integration limiter 7, wiremock 12. Full crate: 46 unit + 7 + 7 + 12 (+7 from phase 06 agent).

Deviations:
- Dir names per phase file: rate_limit/, trade/ (not rate_limiter/).
- Limiter buckets keyed by endpoint kind (search/fetch/data); GGG policy name stored for info only, no endpoint->policy aliasing (endpoints have distinct policies; keeps lock persistence simple).
- State event emitted by commands layer from limiter.snapshot() after every call (not injected closure).
- No separate trade_http_client.rs; shared `http_client.rs` (reusable, UA + timeout; cookies feature off => no cookie jar).
- Gate Cancelled -> AppError::Network "request superseded..." (AppError has no Cancelled variant; spec §7 unchanged).
- Listing omits itemText and accountName (YAGNI/privacy). Leagues keeps entries with realm absent or "poe2".
- policy_bucket.rs 231 LOC incl. ~90 LOC inline tests; trade wiremock test file 301 LOC (tests only).
- CSP assertion implemented as a cargo test (reads tauri.conf.json + capabilities), no separate CI step.
- Stale leagues cache is refetched; no stale-on-error fallback.

Unresolved:
- Live trade2 leagues/search/fetch JSON shapes not verified (no network); implemented per known shape `{result:[{id,realm,text}]}`, lenient serde.
- Frontend must handle Network "request superseded" as silent cancel.
- GGG may reject missing Origin/Referer headers; not added (no browser spoofing). Verify live.
