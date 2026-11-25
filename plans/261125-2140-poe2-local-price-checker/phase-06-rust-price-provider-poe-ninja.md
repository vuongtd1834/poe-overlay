# Phase 06 — Rust price-provider (PriceProvider trait, poe.ninja, disk cache, stale)

## Context Links
- Spec §5 price-provider, §8 aggregator rules, §9 aggregator errors, §11 risk
- poe.ninja PoE2 economy (undocumented) — verify live

## Overview
- Priority: P1 | Status: completed | Effort: 5h
- `PriceProvider` trait; `PoeNinjaProvider` impl; lazy per-overview fetch, disk cache TTL 45m (configurable), stale fallback, max 1 concurrent request. Command `price_lookup(league, category, name)`.

## Key Insights
- Endpoint verified live 2026-11-26: `https://poe.ninja/poe2/api/economy/exchange/current/overview?league=&type=` (see Implementation Notes).
- Categories: currency (+ fragments/omens/essences/runes/soul cores as separate overviews), unique (per item class), gem. Map ParsedItem category -> overview type in TS router (phase 05) or Rust table here (choose Rust table — single source).
- Price unit: values in exalted, divine rate from currency overview -> return both `exalted` & `divine` (spec default: show both, auto-primary).
- poe2scout fallback: trait slot only (no impl).

## Requirements
- Functional: lookup -> `PriceEntry { name, exalted, divine, listingCount?, updatedAt, stale }` or null; cache per (league, overview) at `%APPDATA%/poe-filter-local/cache/ninja/{league}/{overview}.json`; on fetch error/schema change -> stale cache with `stale:true`; no cache + error -> AppError (UI offers trade search).
- Non-functional: never preload all overviews; single in-flight request (tokio Mutex); timeout 10s; UA same as trade.

## Architecture
```
src-tauri/src/price/
  mod.rs
  price_provider_trait.rs   // trait PriceProvider { async fn lookup(...) -> Result<Option<PriceEntry>> }
  price_entry.rs            // PriceEntry serde camelCase
  poe_ninja_provider.rs     // fetch + map overview -> HashMap<name, PriceEntry>
  poe_ninja_types.rs        // serde structs (lenient)
  overview_category_map.rs  // category -> overview type id
  disk_price_cache.rs       // load/save/ttl check, injected clock
src-tauri/src/commands/price_commands.rs
src-tauri/tests/fixtures/ninja/*.json  // captured sample responses (manual, sanitized)
```

## Related Code Files
Create: above. Modify: `lib.rs`, `commands/mod.rs`.

## Implementation Steps
1. MANUAL (once): curl candidate poe.ninja PoE2 endpoints for current league; save 2-3 responses to `tests/fixtures/ninja/`; document exact URLs + fields in phase notes / docs/system-architecture.md.
2. Define serde types (`#[serde(default)]`, lenient) from fixture.
3. disk_price_cache: atomic write; ttl check w/ Clock (reuse phase 02 clock trait).
4. provider: memory map -> disk (fresh) -> fetch (lock) -> save; error -> stale disk -> else Err.
5. Name matching: exact, then case-insensitive; gems keyed by name+level+quality if overview has variants (else name only).
6. Command `price_lookup` + register.
7. Tests: parse fixture; TTL fresh vs expired; stale on 500 (wiremock); bad JSON -> stale; no cache + error -> Err; single-flight (2 concurrent lookups = 1 wiremock hit); divine conversion.

## Todo List
- [x] manual endpoint verification + fixtures
- [x] trait + PriceEntry
- [x] serde types
- [x] disk cache + TTL
- [x] poe.ninja provider + single-flight
- [x] category map (12 overview types live-verified; unique/gem unmapped)
- [x] command
- [x] tests (wiremock + fixtures)
- [ ] Unique + gem aggregator (deferred post-MVP by user; `price_lookup` returns null for them, UI offers trade search)

## Success Criteria
- Tests green; zero real network in tests (met).
- Warm-cache lookup <50ms backend: not measured (open).

## Risk Assessment
- Endpoint changes/blocks (High) -> stale cache, lenient parsing, trait for alt provider.
- League name mismatch between trade2 and ninja -> normalize via table, fallback to slug.

## Security Considerations
- Only GET public data; no cookies; cache files contain public price data only.
- Not routed through GGG limiter (different host) but own single-flight + TTL keeps volume low.

## Next Steps
- Phase 08 PricePanel calls `price_lookup`. Later: poe2scout impl after API verified.

## Implementation Notes (completed 2026-11-25; verified live 2026-11-26)
- Leagues: `GET https://poe.ninja/poe2/api/data/index-state`. Overview: `GET .../poe2/api/economy/exchange/current/overview?league=<League>&type=<Type>`. Response: `core.rates`, `core.primary`, `lines[{id,primaryValue}]`, top-level `items[{id,name,category}]`.
- `primaryValue` is in divine; exalted = primaryValue * rates.exalted. No listing count (null).
- Live 200 on: Currency, Fragments, Essences, Breach, Delirium, Abyss, Expedition, Ritual, Idols, UncutGems, Runes, SoulCores.
- Name -> overview routing is in TS `price-overview-key-refiner.ts` (keys emitted must exist in Rust map; test enforces). Fixture: `src/trade-query/__tests__/fixtures/poe-ninja-overview-names.json`.
- League names: poe.ninja == trade2 ids (no normalization needed).
