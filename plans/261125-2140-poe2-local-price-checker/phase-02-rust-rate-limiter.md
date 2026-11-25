# Phase 02 — Rust rate-limiter + GGG header parsing

## Context Links
- Spec §8 (rate limiting), §10 (tests)
- EE2 reference only: renderer/src/web/price-check/trade/RateLimiter.ts (logic ideas, not ported)

## Overview
- Priority: P1 (anti-ban core) | Status: completed | Effort: 6h
- Pure, clock-injected, per-policy limiter. Header-driven limits, 70% margin, sliding window, resync from `-State`, penalty lock persisted to disk, queue depth 1, no retry.

## Key Insights
- Headers: `X-Rate-Limit-Policy` (name), `X-Rate-Limit-Rules` (e.g. `Ip`), `X-Rate-Limit-Ip` = `hits:period:penalty,...`, `X-Rate-Limit-Ip-State` = `used:period:restricted,...`, `Retry-After`.
- Effective max = max(1, floor(hits*0.7)) per window.
- Before first response per policy: default 1 req / 2s.
- Browser trade use on same IP inflates `used` — resync window count = max(local, state.used).
- Keep logic sync/pure; async wait wrapper separate so tests need no tokio time.

## Requirements
- Functional: `acquire(policy) -> Result<Permit | WaitMs, AppError::RateLimited>`; `on_response(policy, headers, status)`; lock on 429 or restricted>0 until now+max(retry_after, restricted); persist locks JSON `%APPDATA%/poe-filter-local/rate-limit-locks.json`; restore at startup (drop expired); emit `rate-limit-state` snapshot.
- Queue depth 1/policy: new request cancels pending waiter (tokio `watch`/`Notify` token).
- Non-functional: no panic on malformed headers (fallback default); each file <200 LOC.

## Architecture
```
src-tauri/src/rate_limit/
  mod.rs                    // pub use; RateLimiter facade (Mutex<HashMap<String, PolicyBucket>>)
  clock.rs                  // trait Clock { fn now_ms(&self) -> u64 } + SystemClock + test MockClock
  header_parser.rs          // parse_rules("10:5:60,15:10:300") -> Vec<Rule>; parse_state; parse_retry_after
  policy_bucket.rs          // sliding window timestamps, effective limits, check/record/resync, lock
  lock_persistence.rs       // load/save locks JSON (atomic write tmp+rename)
  rate_limit_state_event.rs // RateLimitState struct (serde camelCase) for UI event
  async_gate.rs             // async acquire: sleep until permit, cancellable, queue depth 1
src-tauri/tests/rate_limiter_tests.rs (or #[cfg(test)] in modules)
```
Flow: trade-client -> `gate.acquire("trade-search")` -> wait/err -> request -> `limiter.on_response(policy_from_header, headers, status)`. Policy key for first call = endpoint kind (search/fetch/data/leagues); after first response map endpoint->header policy name.

## Related Code Files
Create: files above. Modify: `src-tauri/src/lib.rs` (mod rate_limit), `Cargo.toml` (serde_json, tokio, thiserror).

## Implementation Steps
1. `Clock` trait + MockClock (AtomicU64, advance()).
2. `header_parser`: parse comma lists of `a:b:c` into structs; tolerate spaces/garbage -> None.
3. `PolicyBucket`: rules Vec<Rule{hits,period_s,penalty_s}>, timestamps VecDeque<u64>; `check(now)` returns Ok or wait_ms (earliest slot across all rules); `record(now)`; `resync(state)` pads synthetic timestamps to match used; `lock_until`.
4. `on_response`: 429 or any restricted>0 -> lock; else update rules + resync.
5. `lock_persistence`: save on every lock change; load on init, discard expired.
6. `async_gate`: per-policy generation counter; new acquire bumps gen, older waiter returns `Cancelled`; sleeps via `tokio::time::sleep` (tests use `tokio::time::pause`).
7. State snapshot -> `rate-limit-state` event emitter callback (closure injected; tauri wiring in phase 03).
8. Tests (cargo): header parse ok/bad; default 1/2s before headers; 70% floor (10 hits -> 7, 1 hit -> 1); sliding window expiry; resync from State; 429 lock + Retry-After; restricted>0 lock; persist+restore+expired drop; per-policy isolation; cancel older waiter.

## Todo List
- [x] clock.rs + MockClock
- [x] header_parser.rs + tests
- [x] policy_bucket.rs + tests
- [x] lock_persistence.rs + tests (tempdir)
- [x] async_gate.rs + cancel test
- [x] rate_limit_state_event.rs
- [x] clippy clean

## Success Criteria
- All listed tests pass; 6 rapid acquires with learned limit 5:10 -> only 3 permitted in 10s, rest wait/cancel.
- Locks survive restart in test (save/load).

## Risk Assessment
- GGG multi-rule (Ip + Account) — only Ip applies (anonymous); parse generic rules list anyway.
- Clock skew vs server — rely on relative periods, never server Date.

## Security Considerations
- Lock file contains only policy names + timestamps; no identifiers.
- No auto-retry path exists in API (by design, no retry fn).

## Next Steps
- Phase 03 consumes `async_gate` + `on_response`.

## Implementation Notes (completed 2026-11-25; post-review 2026-11-26)
- Buckets run on monotonic ms (`Clock::mono_ms`, M1); wall epoch only at lock persist/load.
- Gate waits > 4s refused as `Throttled` -> `AppError::RateLimited{secs}`; nothing recorded or sent (H2).
- `retry_after` 0/absent -> real lock remaining (L-N4).
