# Code Review: rarity-first item copy (no "Item Class:" line)

## Scope
- src-tauri/src/clipboard/should_emit.rs (is_item_text + test)
- src/parser/parser-header-section.ts (parseNamePlate, EE2 gem hack removed)
- src/parser/__tests__/parse-item.test.ts (new describe block)
- Downstream checked: item-text-sections.ts `isItemMissingItemClass`, parser-database-lookup.ts category fallback, use-app-controller.ts handleCopied, clipboard_watcher.rs, fixtures meta-skill-gem / uncut-*.

## Overall
Small, correct change. The Item Class line value was never used by the parser: `parseNamePlate` shifts it off and throws it away. Category always comes from the rarity switch or the base-type lookup (parser-database-lookup.ts:76-82). So dropping the line loses no information. Removing the hack fixes a latent bug: rarity-first non-gem items were forced to Gem and then failed the GEM lookup path. No Critical/High issues.

## Critical
None.

## High
None.

## Medium
1. **Filter false positives (privacy/UX)**, should_emit.rs:28-31. Any text that starts with `Rarity: ` and contains `\n--------` now gets emitted, e.g. an item pasted into a forum post or Discord and copied back, or PoB/trade-site exports. That matches the intent: it is still item text. Real non-item text that fits both conditions is very unlikely. Even then it is only kept in memory (ParseErrorView rawText), never logged (verified: the watcher never logs text, and handleCopied does not log failures). Acceptable risk.
   Optional hardening: check the rarity value against the known set, e.g.
   ```rust
   const RARITIES: [&str; 8] = ["Normal","Magic","Rare","Unique","Gem","Currency","Divination Card","Quest"];
   text.strip_prefix(RARITY_PREFIX).and_then(|r| r.lines().next())
       .is_some_and(|v| RARITIES.contains(&v.trim_end_matches('\r')))
   ```
   Tradeoff: a future rarity value would be silently dropped. The parser's switch already tolerates unknown values, so I would keep the current form (KISS) unless false positives are actually seen.

## Low
2. **Test coverage gaps**, parse-item.test.ts:230-238. The `it.each` covers a 3-line header (rare, unique) and a 2-line header (normal). Suggest adding:
   - `magic-item`: 2-line header with affixes in the name.
   - `uncut-skill-gem`: stripped, it should now give Currency/"Uncut Skill Gem (Level 19)". The old hack would have forced Gem, so this pins down the behaviour change.
   - Optionally a stripped `rare-map` (Waystone).
3. **Header length bound**, item-text-sections.ts:42-45. `isItemMissingItemClass` only accepts a first section of 2-3 lines. Every PoE2 header fits (Rarity + name [+ base]). A future 4-line header copied without Item Class would show `item.parse_error`, which is visible rather than silent. No action needed; noting it as an implicit invariant.
4. **Rust test**, should_emit.rs:63-71. Missing a negative case for `"Rarity: X\nfoo"` (no separator) and a positive case through `should_emit` (not just `is_item_text`). Trivial to add.
5. **Unrelated edits in the test diff.** The test file diff also changes the EXPECTED map (`normal-shield` → Targe, `meta-skill-gem` → "Projected Mirage"). These come from the other uncommitted 1.0 data work, so keep them in that commit and out of this fix's commit.

## Edge cases verified
- Meta-skill gem fixture: it is already rarity-first (`Rarity: Gem` / `Projected Mirage`). The Gem category now comes from the RARITY_GEM case, same result as the hack. Pass.
- Uncut gems (Rarity: Currency): with Item Class they are unchanged. Stripped, they are now Currency, which matches the full copy (an improvement; the old hack gave Gem).
- Currency and divination cards without Item Class: their category comes from the rarity switch, so they are fine.
- CRLF: `"\r\n--------"` contains `"\n--------"`, so it passes (covered by the test).
- Non-EN rarity-first copies are rejected by Rust before reaching the TS wrong-language detector. The detector reads `section[1]`, i.e. it assumes the Item Class form. This was already true before the change; EN-only is in scope.
- No TS-side prefix gate: grep finds no other "Item Class" check outside tests. Pass.
- rawText users (app key, ParseErrorView, `sectionText.includes`) do not depend on the first line. Pass.

## Positive
- The privacy invariant holds: non-matching text resets `last` and is dropped; nothing is logged.
- Separator guard plus size cap keeps the looser prefix narrow.
- Comment at parser-header-section.ts:99 explains why the category is no longer forced.

## Score: 9/10

## Unresolved questions
- The hypothesis is not confirmed. Has someone captured actual clipboard text from the Ritual reward window (and other panels) to confirm it starts at `Rarity:`? Adding a real capture as a fixture would be the best regression test.
- Does an `item-copied` event bring the overlay window to the front? If so, the rare false positive is a visible pop-up, not just in-memory state. That would tip the decision toward the rarity whitelist.
