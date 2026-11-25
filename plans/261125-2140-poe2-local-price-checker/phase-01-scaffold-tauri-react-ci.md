# Phase 01 — Scaffold Tauri 2 + React + TS + Vitest + i18n + CI skeleton

## Context Links
- Spec §5, §10: ../reports/brainstorm-261125-2140-poe2-local-price-checker-spec.md
- Tauri 2 docs (create-tauri-app, capabilities, CSP) — use docs-seeker/context7 at impl time

## Overview
- Priority: P1 (blocks all) | Status: completed | Effort: 4h
- Init repo, Tauri 2 app (React+TS+Vite template), pnpm, Vitest, react-i18next bootstrap, Rust module skeleton, CI (ubuntu lint/test).

## Key Insights
- Not a git repo yet: `git init` + .gitignore first (target/, node_modules/, dist/, *.log).
- Tauri 2 on Linux needs webkit2gtk-4.1 + libsoup3 dev pkgs for `cargo test` of tauri crate; keep pure logic in a lib crate module tree so tests run fast.
- Lock CSP + capabilities from day one (deny remote fetch from webview).

## Requirements
- Functional: `pnpm tauri dev` opens blank window "poe-filter-local"; `pnpm test` + `cargo test` pass (placeholder tests).
- Non-functional: TS strict; ESLint + Prettier; clippy `-D warnings`; files <200 LOC.

## Architecture
```
/home/vuongtd/Projects/Personal/poe-filter-local/
  package.json, pnpm-lock.yaml, vite.config.ts, vitest.config.ts, tsconfig.json, eslint.config.js
  index.html
  src/ main.tsx, app.tsx, i18n/{i18n-init.ts, en.json, vi.json}
  src-tauri/ Cargo.toml, tauri.conf.json, build.rs, capabilities/default.json
    src/ main.rs, lib.rs, app_error.rs, commands/mod.rs
  .github/workflows/ci.yml
  NOTICE (EE2 MIT attribution placeholder), LICENSE
```
- `app_error.rs`: `AppError` enum serialized as `{kind, ...}` per spec §7 (RateLimited/Network/Upstream/Parse) via serde tag="kind".

## Related Code Files
Create: all files above. Modify: none. Delete: none.

## Implementation Steps
1. `git init`; add .gitignore.
2. `pnpm create tauri-app` (React + TS, pnpm) into project root (merge, keep .claude/ CLAUDE.md); identifier `local.poefilter.app`, productName `poe-filter-local`.
3. Add deps: react-i18next, i18next; dev: vitest, @testing-library/react, jsdom, eslint, prettier.
4. `tauri.conf.json`: CSP `default-src 'self'; connect-src ipc: http://ipc.localhost; img-src 'self' data:; style-src 'self' 'unsafe-inline'` (no remote hosts). Window label `main`, visible:false (shown after placement in phase 07).
5. `capabilities/default.json`: only `core:default`, `core:event:default`, `core:window:allow-*` needed; NO http/shell/fs plugins.
6. Rust: create `lib.rs` with `run()`; `app_error.rs` with serde + `thiserror`; `commands/mod.rs` empty registry.
7. i18n bootstrap: `i18n-init.ts` loads en/vi JSON, lng from settings later (default en).
8. Vitest config (jsdom); placeholder test. Cargo placeholder test for AppError serialization.
9. CI `ci.yml` (ubuntu-latest): install webkit deps, pnpm i, lint, typecheck, vitest, `cargo fmt --check`, clippy, cargo test.
10. NOTICE file w/ EE2 MIT copyright text (filled in phase 04).

## Todo List
- [x] git init + .gitignore
- [x] Tauri 2 React-TS scaffold
- [x] CSP + minimal capabilities
- [x] AppError enum + serde test
- [x] `src-tauri/src/app_paths.rs`: single `%APPDATA%/poe-filter-local` resolver (tauri path API) used by limiter locks, caches, settings, logs (phases 02/03/06/07)
- [x] i18n bootstrap
- [x] Vitest + ESLint + Prettier
- [x] CI ubuntu workflow
- [x] NOTICE/LICENSE

## Success Criteria
- `pnpm tauri dev` window opens; `pnpm test`, `pnpm lint`, `cargo test`, `cargo clippy -- -D warnings` green locally and in CI.
- AppError JSON matches spec §7 shape.

## Risk Assessment
- Scaffold overwrites root files -> scaffold in temp dir then copy.
- Linux webkit deps missing -> document apt packages in README.

## Security Considerations
- No tauri-plugin-http/shell/fs; CSP blocks any remote connect from webview (rule 2).

## Next Steps
- Phases 02, 04, 06, 07 can start in parallel.

## Implementation Notes (completed 2026-11-25)
- Scaffold hand-written (no create-tauri-app). Majors pinned: vite 7, vitest 3, eslint 9, TS 5.9, i18next 25, react-i18next 16.
- Icon = generated placeholder (see phase-09 open item). `pnpm tauri dev` not launched (headless); window open verified in Windows smoke.
