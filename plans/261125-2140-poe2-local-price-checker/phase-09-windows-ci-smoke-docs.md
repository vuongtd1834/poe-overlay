# Phase 09 — Windows build CI + manual smoke checklist + docs init

## Context Links
- Spec §10 (CI, manual smoke), §12 success criteria
- Phase 01 CI skeleton

## Overview
- Priority: P2 | Status: completed (manual Windows smoke pending, user) | Effort: 4h
- windows-latest release build on tag (unsigned NSIS/MSI, published as **draft GitHub Release**); smoke checklist doc; initial docs set.

## Key Insights
- Dev is Linux; Windows-only behaviors (clipboard lock, monitors, %APPDATA%) verified manually by checklist.
- Code signing out of scope; SmartScreen warning expected (document).

## Requirements
- Functional: tag `v*` -> GitHub Actions windows-latest builds via `tauri-apps/tauri-action`, creates **draft GitHub Release** with installers attached (user decision 2026-11-25).
- Docs: README, docs/{project-overview-pdr.md, system-architecture.md, code-standards.md, codebase-summary.md, deployment-guide.md, project-roadmap.md, project-changelog.md, windows-smoke-checklist.md} (names as built; user chose these).

## Architecture
```
.github/workflows/release-windows.yml
docs/windows-smoke-checklist.md
docs/*.md (listed above)
README.md
```

## Related Code Files
Create: above. Modify: `.github/workflows/ci.yml` (add anti-ban static checks: no `SetWindowsHookEx|SendInput|POESESSID|ReadProcessMemory` grep; no remote hosts in CSP; no vue imports).

## Implementation Steps
1. release-windows.yml: checkout, pnpm, rust stable, tauri-action with `releaseDraft: true`, `contents: write` permission only.
2. Anti-ban grep job in ci.yml (fails build on match, excluding docs/plans).
3. Smoke checklist (Windows, EN client): currency copy = 0 GGG req (debug log counter); rare = 0 until Search then exactly 2; 6 rapid Searches -> client blocks, zero server 429; Load more = 1; repeat query <3m = 0; monitor unplug -> primary fallback; saved pos off-screen -> fallback; EN/VI toggle; pause works; corrupt settings -> .bak notice; non-item text ignored; Ctrl+C hint shown.
4. Add debug request counter in Rust logs (if not already) to make smoke verifiable.
5. Docs init (docs-manager agent at impl time): architecture from spec §5/§8, anti-ban rules, data update procedure (recopy EE2 data + SHA in NOTICE).

## Todo List
- [x] release-windows workflow
- [x] anti-ban static checks
- [x] smoke checklist doc
- [x] request counter in debug logs
- [x] docs init + README
- [ ] run smoke on Windows, record results in changelog (user; success criterion, blocks plan close)
- [ ] release workflow dry run on `v*` tag: never run, tauri bundle never built in CI
- [ ] replace 32px placeholder icon (upscaled) with 1024px art, regenerate `src-tauri/icons/`

## Success Criteria
- Tag build produces installer; smoke checklist all pass on Windows; spec §12 criteria verified.

## Risk Assessment
- Webview2 missing on old Windows -> tauri bootstrapper (embed download) default.
- Grep false positives -> scope to src/ and src-tauri/src/.

## Security Considerations
- No secrets in CI (unsigned build); no GITHUB_TOKEN write beyond release.

## Next Steps
- Post-MVP: poe2scout provider, pseudo stats, data update automation, code signing.

## Implementation Notes (completed 2026-11-25 except smoke)
- Anti-ban check: `scripts/check-anti-ban-rules.sh` (in ci.yml) + no-vue grep in ci.yml.
- Release: tag `v*`, windows-latest, tauri-action, `releaseDraft: true`, `contents: write`. Never executed.
- Request counter logs at debug level only (`settings.debug`).
- Open: Windows smoke (user), release dry run, icon art.
