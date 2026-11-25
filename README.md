# poe-filter-local

Local-only PoE2 price checker (Tauri 2 + React + TypeScript). Windows target; Linux for dev/CI.

## Dev

    pnpm install
    pnpm tauri dev      # run app
    pnpm lint && pnpm typecheck && pnpm test
    cd src-tauri && cargo fmt --check && cargo clippy --all-targets -- -D warnings && cargo test

Linux deps (Debian/Ubuntu): `libwebkit2gtk-4.1-dev libsoup-3.0-dev libgtk-3-dev libayatana-appindicator3-dev librsvg2-dev libssl-dev patchelf`

Webview CSP forbids remote connections; all network access goes through Rust.

## Docs and release

See `docs/` (overview, architecture, code standards, deployment guide, `windows-smoke-checklist.md`). Pushing a `v*` tag builds an unsigned Windows installer into a draft GitHub Release. Anti-ban static check: `scripts/check-anti-ban-rules.sh`.
