# Deployment Guide

## CI (`.github/workflows/ci.yml`, ubuntu, every push/PR)

lint, typecheck, no-Vue grep, anti-ban script, vitest, vite build, cargo fmt/clippy/test.

## Release

1. Bump version in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json` (keep equal; UA uses Cargo version).
2. `git tag vX.Y.Z && git push origin vX.Y.Z`.
3. `release-windows.yml` (windows-latest, `tauri-apps/tauri-action`, permissions `contents: write` only) builds NSIS/MSI and creates a **draft** GitHub Release.
4. Run `docs/windows-smoke-checklist.md` on the installer, then publish the draft.

Unsigned: SmartScreen warns ("More info" -> "Run anyway"). Code signing is post-MVP. WebView2 is bootstrapped by the Tauri installer when missing.

## Updating bundled game data

Recopy EE2 `renderer/public/data/en/{items,stats}.ndjson` (and client strings if changed) into `public/data/en/` / `src/assets/data/`, record the EE2 commit SHA in `NOTICE`, run `pnpm test` (snapshots may change; review diffs).

PoE2 1.0 `stats.ndjson` contains stat group lines (`resolve` strategy). They are resolved at runtime by `src/parser/stat-group-resolver.ts`; keep `src/parser/__tests__/stat-group-resolution-1-0.test.ts` passing.

Name rules in `src/trade-query/price-overview-key-refiner.ts` depend on English item names. If the data changes, the test against `src/trade-query/__tests__/fixtures/poe-ninja-overview-names.json` must still pass. Re-probe poe.ninja overviews if membership changes (a misrouted item shows "No aggregator price", not an error).

## Icons

Source: `src-tauri/app-icon.svg` (original gold-framed mirror artwork). Regenerate with `pnpm tauri icon src-tauri/app-icon.svg`, then delete the generated `icons/android/` and `icons/ios/` dirs. Keep only desktop icons listed in `tauri.conf.json`.
