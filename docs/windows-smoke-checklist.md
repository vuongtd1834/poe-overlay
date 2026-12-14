# Windows Manual Smoke Checklist

Run on Windows with the EN PoE2 client, using the unsigned installer from the draft release (SmartScreen warning expected: More info -> Run anyway).

## Setup

1. Enable debug in Settings (`debug: true` in `%APPDATA%\poe-filter-local\settings.json`), restart.
2. Open `<install dir>\logs\app.log` (per-user install: `%LOCALAPPDATA%\poe-filter-local\logs\app.log`; fallback `%APPDATA%\poe-filter-local\logs\app.log`; the first line names the path). Each outbound request logs `outbound request #N kind=<search|fetch|data|ninja>` (no URL/query/item text). Note N before each test; count = delta.

## Checks (record PASS/FAIL + date)

| #   | Check                                                                                                  | Expected                                                                                                                                      | Result |
| --- | ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Copy a currency item (Ctrl+C)                                                                          | Price shown, 0 `search/fetch/data` lines (at most 1 `ninja` on cold cache; 0 on warm)                                                         |        |
| 2   | Copy a rare (Ctrl+Alt+C)                                                                               | Filters shown, 0 new requests until Search                                                                                                    |        |
| 3   | Click Search on the rare                                                                               | Exactly 2 requests (`search` + `fetch`)                                                                                                       |        |
| 4   | Click Search 6 times rapidly                                                                           | Waits up to 4 s per slot; longer waits refused with countdown banner; Retry enabled only at 0 (manual). Zero server 429 (no `429` in app.log) |        |
| 5   | Click Load more                                                                                        | Exactly 1 `fetch`                                                                                                                             |        |
| 6   | Repeat the identical query within 3 min                                                                | 0 requests (cached)                                                                                                                           |        |
| 7   | Unplug second monitor / start with one monitor                                                         | Window opens on primary                                                                                                                       |        |
| 8   | Move window, quit, move saved position off-screen (edit `windowPos`), start                            | Falls back to a visible position                                                                                                              |        |
| 9   | Second monitor present at start                                                                        | Window opens on non-primary monitor                                                                                                           |        |
| 10  | Toggle EN/VI in Settings                                                                               | All labels switch, persisted                                                                                                                  |        |
| 11  | Pause toggle, copy an item                                                                             | Nothing processed while paused; resumes after unpause                                                                                         |        |
| 12  | Corrupt `settings.json` (invalid JSON), start                                                          | Defaults loaded, `settings.json.bak` created, notice shown                                                                                    |        |
| 13  | Copy non-item text                                                                                     | Ignored silently                                                                                                                              |        |
| 14  | Copy item with plain Ctrl+C (non-currency)                                                             | Hint to use Ctrl+Alt+C shown                                                                                                                  |        |
| 15  | Currency/unique/gem lookup latency, warm cache                                                         | < 500 ms                                                                                                                                      |        |
| 16  | Clipboard held by another app                                                                          | No crash; next copy still detected                                                                                                            |        |
| 17  | Installer: installs, launches, WebView2 present or bootstrapped                                        | OK                                                                                                                                            |        |
| 18  | Settings: set cache TTL to 0, then 99999, save (no restart)                                            | Stored and shown as 5 and 1440 min; cache TTL applied immediately                                                                             |        |
| 19  | Settings: "Reload leagues" with network down, after a successful load                                  | Previous league list kept; app stays usable                                                                                                   |        |
| 20  | After a Search, click "Trade ↗" in the last listings column                                            | Default browser opens the same search on pathofexile.com trade (correct league); 0 new app requests                                           |        |
| 21  | Settings: set "Mouse copy button" to Mouse 5, save. In PoE2 (foreground), hover an item, press Mouse 5 | Price/filter window updates with the hovered item; one copy per press (no double copy)                                                        |        |
| 22  | With Mouse 5 set, press Mouse 5 in another app (e.g. browser, Explorer)                                | Normal side-button behaviour (passes through); no copy triggered                                                                              |        |
| 23  | Set "Mouse copy button" back to Off, save. In PoE2, press Mouse 5                                      | Normal side-button behaviour; no copy triggered (hook removed)                                                                                |        |
| 24  | Copy an item from PoE2 1.0 (e.g. Trap or Targe base) with Ctrl+C or Ctrl+Alt+C                         | Item parsed, not "item not found"; mods matched                                                                                               |        |
| 25  | Copy item, click Search in the app, then hover another item in PoE2 and press Ctrl+Alt+C (or Mouse 5)  | Game is focused again after Search; the new item replaces the old one and its results                                                         |        |

## Also verify (unverified at dev time)

- Live trade2 shapes (leagues/search/fetch) parse; GGG accepts requests with only the honest UA.
- `core:event` default capability is enough for `listen` (events arrive in UI).
- Unique/gem overviews: expect "No aggregator price" + manual Search (not implemented on ninja endpoint).

Record results in `docs/project-changelog.md`.
