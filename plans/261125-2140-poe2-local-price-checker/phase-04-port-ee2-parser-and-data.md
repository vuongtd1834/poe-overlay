# Phase 04 — Port EE2 parser + bundled data + fixture tests

## Context Links
- EE2 (MIT, master): https://github.com/kvan7/Exiled-Exchange-2
- Parser: renderer/src/parser/{ParsedItem,Parser,advanced-mod-desc,augment-builder,calc-base,calc-q20,index,magic-name,meta,modifiers,stat-translations,utils}.ts
- Data loader: renderer/src/assets/data/{index.ts,interfaces.ts}
- Data files (verified 2026-11-25): renderer/public/data/en/{items.ndjson (~1.6MB), stats.ndjson (~0.9MB), client_strings.js, app_i18n.json}
- Spec §5 item-parser, §9 parser cases

## Overview
- Priority: P1 | Status: completed | Effort: 12h (largest risk)
- Port pure-TS parser to `src/parser/`, decoupled from Vue reactivity/stores; bundle EN data; fixture-based Vitest snapshots.

## Key Insights
- EE2 couples to Vue: `ref/shallowRef` in data loader, `AppConfig()` store reads (e.g. language, league), i18n `t()` in some paths. Replace with plain module state + explicit params (`ParserContext { clientStrings, items, stats }`).
- `client_strings.js` is JS module (export default) -> convert once to `client-strings-en.ts` or JSON.
- Data loaded async (fetch ndjson from `/data/en/` in public/) — keep via Vite `public/` dir + `fetch` (same-origin, allowed by CSP 'self').
- Keep EE2 file structure but kebab-case names; split any file >200 LOC (Parser.ts is large -> split by section parser).
- Non-EN detection: first line must be `Item Class:` (EN) else error "EN client only".

## Requirements
- Functional: `parseItem(text): Result<ParsedItem, ParseError>`; supports currency, unique, gem, rare, magic, normal, waystone, jewel, corrupted, unidentified, Ctrl+C vs Ctrl+Alt+C (flag `hasAdvancedInfo`).
- Unmapped mods kept with `unrecognized: true` (not dropped).
- Non-functional: no Vue import anywhere (`grep -r "from 'vue'" src/` = 0); MIT header comment on each ported file.

## Architecture
```
public/data/en/{items.ndjson, stats.ndjson}
src/assets/data/
  game-data-loader.ts        // loadGameData(): fetch+parse ndjson -> maps (from EE2 assets/data/index.ts)
  game-data-interfaces.ts    // from interfaces.ts
  client-strings-en.ts       // converted client_strings.js
src/parser/
  index.ts                   // parseItem export
  parsed-item.ts             // ParsedItem types
  item-text-sections.ts      // split text into sections
  parser-header-section.ts   // rarity/name/base
  parser-properties-section.ts
  parser-modifiers-section.ts
  parser-misc-sections.ts    // corrupted, unidentified, sockets, requirements
  advanced-mod-desc.ts, augment-builder.ts, calc-base.ts, calc-q20.ts
  magic-name.ts, meta.ts, modifiers.ts, stat-translations.ts, parser-utils.ts
src/parser/__fixtures__/*.txt     // real item texts
src/parser/__tests__/parse-item.test.ts (+ snapshots)
NOTICE                       // EE2 MIT copyright + data attribution
```

## Related Code Files
Create: above. Modify: `NOTICE`, `vitest.config.ts` (fixture loader / node fs for data in tests). Delete: none.

## Implementation Steps
1. Clone EE2 master to scratch (outside repo); record commit SHA in NOTICE.
2. Copy `renderer/public/data/en/{items,stats}.ndjson` -> `public/data/en/`; convert `client_strings.js` -> TS. Skip other langs, `item-drop.json`, `app_i18n.json` (EE2 UI strings, not needed).
3. Port `assets/data/index.ts` -> `game-data-loader.ts`: remove Vue refs; expose `initGameData(source)` where source = fetch (app) or fs (tests).
4. Port parser files one by one; replace `AppConfig()`/store reads with params; strip i18n UI calls; keep regex/logic verbatim.
5. Split Parser.ts by section into files above (<200 LOC each).
6. Fixtures: collect 12+ real EN item texts (from EE2 test fixtures if present in repo — check `renderer/src/parser/*.test.ts`/`__tests__`; then fill gaps with texts user copies in-game via Ctrl+Alt+C — user decision; no wiki-synthesized texts): rare armour, rare weapon, magic, unique, gem, currency stack, waystone, jewel, corrupted, unidentified, Ctrl+C variant, non-EN sample.
7. Vitest snapshot per fixture + explicit asserts (rarity, category, mod count, unrecognized count).
8. Error boundary contract: `parseItem` never throws (wrap -> ParseError).
9. Add CI grep check: no `vue` imports in src.

## Todo List
- [x] clone EE2 + record SHA
- [x] copy data + NOTICE
- [x] port data loader (no Vue)
- [x] port parser modules + split
- [x] fixtures (27 real EE2 fixtures; categories missing listed in __fixtures__/README.md)
- [x] snapshot + assert tests
- [x] non-EN + exception handling
- [x] no-vue CI check

## Success Criteria
- All fixtures parse with expected category/rarity; snapshots stable; `pnpm test` green; zero vue imports; typecheck clean.
- Data load < 300ms on dev machine.

## Risk Assessment
- Hidden Vue/store coupling deeper than expected (High) -> port bottom-up (utils -> stat-translations -> modifiers -> Parser), compile after each; budget buffer in 12h.
- PoE2 patch changes text format -> fixtures date-tagged; data update = recopy from EE2.
- Bundle size (~2.5MB data) -> acceptable for desktop; lazy-load at startup.

## Security Considerations
- Clipboard text treated as untrusted: no eval, regex only; cap input length (e.g. 16KB) before parsing.
- MIT license compliance: NOTICE + per-file header.

## Next Steps
- Phase 05 consumes ParsedItem; phase 08 calls parseItem on `item-copied`.

## Implementation Notes (completed 2026-11-25)
- EE2 commit cca30662bf31eaf38bd711e2ec1a6b899a06c40e (recorded in NOTICE). Data: items/stats ndjson in `public/data/en/`; client strings -> `src/assets/data/client-strings-en.ts`.
- Loader: `initGameData(source)`; in-memory Maps replace EE2 prebuilt `.bin` hash indexes; `fetchDataSource` (app) / fs source (tests). Trade2 items/stats fallback is injected via `setTradeData()` (no network in TS).
- API: `parseItem(text): {ok,value}|{ok:false,error:{code,message}}`, never throws, 16KB cap. EE2 "unmapped mod" = `unknownModifiers` (kept, not dropped). `hasAdvancedInfo` flag added.
- Dropped (PoE1-only / UI-only): calc-base, parseVaalGemName, parseModifiersPoe2, Heist/Atzoatl/MirroredTablet/FilledCoffin parsers, saved-augment auto-fill, non-EN language tables (kept only for wrong-language error).
- Files split to <200 LOC (data/interfaces/test files excepted).
