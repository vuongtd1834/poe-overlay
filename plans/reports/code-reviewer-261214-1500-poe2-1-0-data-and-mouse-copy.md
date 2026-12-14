# Code Review: PoE2 1.0 data port + opt-in mouse copy button

Scope: uncommitted diff (excl. ndjson bodies) + untracked mouse_copy/, stat-group-resolver.ts, stat-group-interfaces.ts, tests. Score: **8/10**.

## Critical
None.

## Important

1. **Deadlock / input stall: `GetWindowTextW` on own window from LL hook** — `src-tauri/src/mouse_copy/windows_mouse_hook.rs:130`.
   For windows owned by the calling process, GetWindowTextW *sends* WM_GETTEXT to the owning (main/UI) thread. When our Tauri window is foreground and target XBUTTON pressed:
   - main thread busy -> hook blocks -> whole-system mouse input stalls up to LowLevelHooksTimeout; repeated -> Windows silently removes hook.
   - `save_settings` is a sync Tauri command (runs on main thread) -> `apply(Off)` -> `stop()` -> `join()` (non-pumping wait). If hook thread is inside GetWindowTextW at that moment -> mutual wait = app deadlock. Narrow but user is literally clicking in our window at that time.
   Fix: bail before GetWindowTextW if foreground belongs to us (or use `InternalGetWindowText`, which never sends messages):
   ```rust
   let hwnd = GetForegroundWindow();
   let mut pid = 0u32;
   GetWindowThreadProcessId(hwnd, &mut pid);
   if hwnd.is_null() || pid == GetCurrentProcessId() { return false; }
   ```
2. **SendInput result unchecked; possible stuck modifiers** — `windows_mouse_hook.rs:184-186`. If PoE2 runs elevated (UIPI) or desktop locked, SendInput returns 0 silently: press swallowed, nothing copied, no log. If `down` succeeds and `up` fails/partial -> Ctrl+Alt stuck system-wide. Fix: check return == len, `log::warn!` on short write; if down inserted but up failed, retry up once.
3. **`wScan: 0`** — `windows_mouse_hook.rs:163`. Raw-input/DirectInput games may read scan codes; VK-only injection yields MakeCode 0. Untested on Windows. Fix: `wScan: MapVirtualKeyW(vk as u32, MAPVK_VK_TO_VSC) as u16` (feature `Win32_UI_Input_KeyboardAndMouse` already on).
4. **Anti-ban allow-list too broad** — `scripts/check-anti-ban-rules.sh` `grep -v "^src-tauri/src/mouse_copy/"` exempts the whole dir from *every* pattern (keybd_event, mouse_event, OpenProcess, ReadProcessMemory, Client.txt, POESESSID...). Fix: exempt only the two needed APIs inside that dir, e.g. pipe hits through
   `grep -vE "^${ALLOWED_PREFIX}[^:]+:[0-9]+:.*(SetWindowsHookEx|SendInput)"` and additionally fail if a mouse_copy line matches the remaining pattern (`keybd_event|mouse_event|OpenProcess|ReadProcessMemory|...`).

## Nits

- `windows_mouse_hook.rs:114,118` `SWALLOWING_UP` is a bool not tied to button: switch Mouse4->Mouse5 while holding Mouse4 can swallow a later unpaired Mouse5 up (down delivered to app, up eaten). Store swallowed xbutton id in `AtomicU16` and compare on up.
- `windows_mouse_hook.rs:152` `.expect("spawn mouse-copy sender")` panics in setup/command on spawn failure; contract says "errors never fatal". Return `Result` and propagate to `start()`.
- Injected Ctrl/Alt up desyncs physically held modifiers; held Shift turns chord into Ctrl+Alt+Shift+C. Optional: skip when `GetAsyncKeyState` shows Ctrl/Shift/Alt down, or accept & document.
- Hook silently removed by Windows on timeout is undetected; acceptable once (1) is fixed.
- `is_poe2_foreground` allocates String per press; compare `&buf[..len]` with `"Path of Exile 2".encode_utf16()`. Cosmetic.
- `settings_model.rs` `#[serde(other)]` only covers unknown *strings*; `"mouseCopyButton": null`/number still fails whole file -> `.bak` + defaults. Low risk (hand edits only). Older app versions ignore new field (no deny_unknown_fields) — backward compat OK.
- Plan TODOs not implemented: `isSocketBound`, `exchangeable` interface fields, `resolveFirstStatRef`, `Coin="AssassinCoin"`. YAGNI-fine if unused; update plan checkboxes to reflect (all still `[ ]`).
- `trade-query-stat-groups.ts:66` `STAT_BY_REF("#% increased effect")` ref absent in both old and new data -> flask "not" filter is dead code (pre-existing, not this diff).
- Data parity (same as upstream): group test values "Overseer Tablet" and "Shield" never match local categories (`Tablet="TowerAugment"`, Targe items are "Targe"), so those groups fall to catch-all member. Fine for now.

## Port fidelity (EE2 7f0baaaf7d) — OK
- `resolveStatGroup` matches `_resolveTranslation` for select/filter/only-type/with-ref/trivial-merge incl. onTrade filtering + null catch-all; trivial-merge copy-not-mutate is correct (callers compare by `stat.ref`, not identity).
- `STAT_BY_MATCH_STR` unique-in-group, `STAT_BY_MATCH_STR_V2`, `pseudoStatByRef` match upstream. Empty-modifier refs verified single pseudo stats in data.
- `STAT_BY_REF` first-wins vs old last-wins: 40 duplicate refs exist, but current callers (Adds # to # Fire/Cold/Lightning) are single stats -> no behaviour change.
- `Trap="TrapTool"`, `Targe="Targe"` verified against items.ndjson `craftable.category` (category comes from DB lookup, not Item Class text) — deliberate, correct deviation from upstream `"Trap"`. TowerShield/CrestShield absent from data, correctly omitted. Trade ids match upstream (`armour.shield`, `weapon.trap`).
- `()`/`(...)` strip + ZWSP strip match upstream.

## Positive
- Hook only installed when enabled; LLMHF_INJECTED ignored (no feedback loop); hook proc does no blocking work besides (1); coalescing park/unpark = max 1 chord per press; mutex serialises apply; hook thread id handshake via channel before returning; WM_QUIT + join + Unhook on same thread is correct.
- Off default, serde fallback, merge test, UI hint "Windows only".

## Unresolved questions
1. Does PoE2 1.0 read keyboard via raw input (would make wScan mandatory)? Needs Windows smoke test.
2. Is PoE2 ever run elevated by users (UIPI would silently block SendInput from non-elevated app)?
3. Confirm Tauri 2 version runs sync `save_settings` on main thread (affects deadlock path in (1); stall path exists regardless).
