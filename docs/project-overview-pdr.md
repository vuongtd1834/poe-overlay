# Project Overview / PDR

Last updated: 2026-12-14.

**poe-filter-local**: local-only Path of Exile 2 price checker. Tauri 2 (Rust) + React 19 + TypeScript. Windows target; Linux for dev/CI. Status: MVP code complete; Windows smoke, release run and VI review pending.

## Goals

- Watch clipboard for item text (`Item Class:`), parse locally, show price fast.
- Low ban risk: no input hooks or injection, no process or `Client.txt` access, no admin, no session cookies. One exception: the opt-in mouse copy button (below), off by default.
- EN/VI UI.

## Behavior

| Item kind                                                                                                              | Price source                                | Requests                                                                                                               |
| ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Currency, fragments, essences, runes, soul cores, breach, delirium, abyss, expedition, ritual/omens, idols, uncut gems | poe.ninja PoE2 exchange overview            | 0 GGG requests. Cached on disk; TTL default 45 min (5..1440, live-applied). Stale shown and labelled.                  |
| Rare, magic, waystone, jewel, uniques, gems                                                                            | anonymous trade2, on manual **Search** only | Search = search + fetch first 10 (2 requests). Load more = 1 fetch. Identical query within 3 min = cached, 0 requests. |

- Unique and gem items have no aggregator price; the UI says so and offers manual Search.
- Artifacts, coinage, petition/runic splinters and liquid verisium have no poe.ninja overview and show no price.
- Rate limits: the gate waits up to 4 s for a slot. Longer waits are refused and shown as a countdown; retry is manual only.
- Window prefers a non-primary monitor and falls back to primary. Position is persisted and checked for visibility.
- Optional mouse copy (Settings `mouseCopyButton`: `off` default, `mouse4`, `mouse5`; Windows only). With PoE2 in the foreground, the chosen side button is swallowed and sends one Ctrl+Alt+C, so the game copies the hovered item. Other windows get the normal button. `off` removes the hook. This is the single, user-approved exception to the no-hooks rule.

## Verified facts

| Claim                                                                                                                                         | Status                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------- |
| poe.ninja overview types (12): Currency, Fragments, Essences, Breach, Delirium, Abyss, Expedition, Ritual, Idols, UncutGems, Runes, SoulCores | Verified live, HTTP 200 (2026-11-26)      |
| poe.ninja PoE2 league names equal trade2 league ids                                                                                           | Verified                                  |
| Trade2 property filter ids (`equipment_filters`, `map_filters`)                                                                               | Verified live                             |
| Live trade2 leagues/search/fetch response shapes and GGG acceptance of honest UA                                                              | Not yet verified in the Windows smoke run |
| Unique/gem aggregator price                                                                                                                   | Not implemented (post-MVP)                |

## Non-goals (MVP)

poe2scout provider (trait slot only), pseudo stat totals, code signing, auto data update, languages other than EN item text, seller names, unique/gem poe.ninja prices.

## Success criteria (spec §12)

| Criterion                                    | How checked                             |
| -------------------------------------------- | --------------------------------------- |
| Price < 500 ms warm                          | Windows smoke #15                       |
| Zero server 429 under rapid clicks           | Smoke #4; limiter + gate tests          |
| No hook/injection code outside `mouse_copy/` | `scripts/check-anti-ban-rules.sh` in CI |
| Mouse copy only when opted in                | Smoke #21-#23                           |
| All labels EN + VI                           | i18n key-parity test; smoke #10         |
| Correct monitor choice                       | Smoke #7, #9                            |
| Test suite green                             | 281 TS, 104 Rust                        |

Spec: `plans/reports/brainstorm-261125-2140-poe2-local-price-checker-spec.md`. Plan: `plans/261125-2140-poe2-local-price-checker/`. Roadmap: [project-roadmap.md](./project-roadmap.md).
