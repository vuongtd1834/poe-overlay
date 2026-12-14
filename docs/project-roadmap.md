# Project Roadmap

Last updated: 2026-12-14.

## MVP status

Code complete (2026-11-26, after two review-fix rounds). Test suite: 281 TS, 104 Rust; lint, typecheck, anti-ban check, fmt, clippy and build green.

| Phase                           | Status                                 |
| ------------------------------- | -------------------------------------- |
| 01 Scaffold + CI                | Done                                   |
| 02 Rate limiter                 | Done                                   |
| 03 Trade client + CSP           | Done                                   |
| 04 Parser/data port             | Done                                   |
| 05 Query builder                | Done                                   |
| 06 poe.ninja provider           | Done (12 overview types live-verified) |
| 07 Clipboard/settings/window    | Done                                   |
| 08 React UI + i18n              | Done                                   |
| 09 Windows CI + smoke + docs    | Done except manual steps below         |
| 10 Review fixes (2026-11-25/26) | Done                                   |

## Unreleased (2026-12-14)

| Item                                                       | Status                           |
| ---------------------------------------------------------- | -------------------------------- |
| PoE2 1.0 game data + stat group resolver                   | Code done; Windows smoke pending |
| Opt-in mouse side-button copy (`mouseCopyButton`, Windows) | Code done; Windows smoke pending |

## Remaining before MVP release

| Item                                                             | Owner | Status  |
| ---------------------------------------------------------------- | ----- | ------- |
| Windows manual smoke ([checklist](./windows-smoke-checklist.md)) | User  | Pending |
| Tagged release run (`v*`) producing draft GitHub Release         | User  | Pending |
| Native VI wording review                                         | User  | Pending |

## Post-MVP

| Item                                 | Notes                                                                                                       |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
| Unique / gem aggregator              | Unique and gem prices are not on the poe.ninja overview endpoint; needs a separate source or manual mapping |
| "Update data" button                 | Re-fetch EE2 game data from inside the app (today: manual recopy, see deployment guide)                     |
| Pseudo stat totals                   | Trade pseudo filters are stubbed                                                                            |
| poe2scout provider                   | Trait slot exists; no implementation                                                                        |
| Data update automation, code signing | Deferred                                                                                                    |

## Open questions

- Windows smoke: live trade2 response shapes and GGG acceptance of the honest UA are still unverified (see checklist).
- Unique/gem "No aggregator price" expectation is unconfirmed on Windows.
