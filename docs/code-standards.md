# Code Standards

Last updated: 2026-12-14.

## General

- Descriptive file names: kebab-case for TS/TSX/JS/shell (`settings-dialog.tsx`), snake_case for Rust (`trade_leagues.rs`). Keep files under ~200 LOC where practical; data and type files are exempt.
- Webview never talks to the network. Add no http, shell or fs Tauri plugins.
- Ported EE2 files keep the MIT header; attribution and commit SHA live in `NOTICE`.
- Conventional commits, no AI references.

## TypeScript / React

- `strict` TS; ESLint + Prettier (`pnpm lint`); Vitest (`pnpm test`).
- No Vue imports in `src/` (CI grep + `no-vue-imports` test).
- `@tauri-apps/api` is imported only in `src/ui/tauri-bridge.ts`. Components use the bridge context.
- Rate-limit state from the backend is `RateLimitState[]`. Reducers replace the map; non-array payloads are ignored.
- Trade search requires a league. Empty league returns early in `use-trade-search.ts`.
- Shared numeric guard: `finiteNumber` (used by trade query builders in `trade-query/`). Do not re-implement it per module.
- Wrap render-critical subtrees (e.g. rate-limit badge) in `RenderErrorBoundary`.
- Every user-visible string goes through i18n; `en.json` and `vi.json` must keep key parity.

## Rust

- `cargo fmt --check`, `cargo clippy --all-targets -- -D warnings`, `cargo test`.
- Fallible Tauri commands return `Result<_, AppError>`. Map every external failure to a variant; no `unwrap` on I/O or network.
- Use `log::warn!` / `log::debug!`, not `eprintln!`.
- Mutex poisoning: use `lock().unwrap_or_else(|e| e.into_inner())`. Do not panic on a poisoned lock.
- Time:
  - `Clock::mono_ms()` for sliding windows and anything that must not go backwards.
  - `Clock::now_ms()` (epoch) only for persisted expiries and cache ages. Convert at persist/load.
  - Inject `Clock` in tests (`MockClock`).
- Writes to disk go through `fs_atomic::write_atomic` / `write_json_atomic` (unique tmp + rename). No direct `std::fs::write` for state files.
- Settings: `SettingsStore` is the only writer of `settings.json`. Mutate with `update(|s| ...)`. Never read-modify-write the file elsewhere.
- Settings values are sanitized on load and save (`ninjaTtlMin` clamped to 5..1440).
- Tests use wiremock for HTTP and tempdirs for disk. No test contacts real GGG or poe.ninja.

## Rate limiting and anti-ban (hard rules)

1. No input hooks, `SendInput`, process memory, `Client.txt` reads, or admin. One exception: `src-tauri/src/mouse_copy/` (opt-in `mouseCopyButton`, default `off`, Windows only) may use `WH_MOUSE_LL` and `SendInput`. It is the only allow-listed location. Do not add input hook or injection code anywhere else.
2. GGG and poe.ninja HTTP only in Rust, through the limiter / gate. CSP and capabilities deny remote hosts.
3. No `POESESSID` or cookies. Honest UA `poe-filter-local/<version>`.
4. No automatic retry of 429s. Waits longer than `MAX_GATE_WAIT_MS` (4000 ms) are refused (`Throttled`), not queued. Retry is manual and only after the countdown reaches 0.
5. No preload of trade calls. One click costs at most 2 GGG requests (search + fetch).
6. Debug logs record `outbound request #N kind=...` and, for a search rejected with 400, the query body. Never URL or item text; warn-level lines carry only limiter key, status, GGG message and league.

`scripts/check-anti-ban-rules.sh` (run in CI) greps `src/`, `src-tauri/src/`, `public/` (excluding tests and fixtures) for `SetWindowsHookEx|SendInput|keybd_event|mouse_event|enigo|rdev|uiohook|robotjs|POESESSID|ReadProcessMemory|OpenProcess|Client.txt`, checks `Cargo.toml` for input crates, and checks the CSP for remote hosts. Under `src-tauri/src/mouse_copy/` only `SetWindowsHookEx`/`SendInput` matches are allow-listed; every other pattern still fails there. Do not write these words in production code or comments outside that module.

## Error model

`AppError` (Rust) is the only error shape crossing IPC. Variants and their UI mapping are listed in [system-architecture.md](./system-architecture.md#apperror). Add a variant only with:

- a Rust serialization test (`app_error.rs`),
- the TS type in `tauri-contract-types.ts`,
- a `ui-error.ts` mapping and banner copy in en and vi.

## Tests

| Layer               | Tool                     | Rule                                                                       |
| ------------------- | ------------------------ | -------------------------------------------------------------------------- |
| TS unit / UI        | Vitest + Testing Library | Fake bridge in `ui/__tests__/fake-bridge.ts`                               |
| Parser              | Vitest snapshots         | Review snapshot diffs before updating                                      |
| Trade filters       | Vitest                   | Every trade2 id used must be in the allow-list test                        |
| Price keys          | Vitest                   | Every key emitted by `aggregatorKeyFor` must exist in Rust `overview_type` |
| Rust limiter / gate | cargo test               | Injected clock, no sleeps longer than needed                               |
| Rust HTTP           | wiremock                 | Fixtures only                                                              |

## Commits

Conventional commits (`feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`). No AI references. Keep commits focused on the code change.
