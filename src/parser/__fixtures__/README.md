# Parser fixtures

Real in-game item copies (Ctrl+Alt+C advanced format) taken verbatim from
Exiled Exchange 2 `renderer/specs/Parser/items.ts` (MIT, commit cca3066, see
`/NOTICE`). File name = kebab-case of the EE2 constant name.

Game data in `public/data/en` is from the same commit; the data is newer/older
than some fixtures (e.g. `two-line-one-implicit-item` is a Tablet whose base is
not in the bundled data -> expected `item.unknown`).

Add your own in-game copies as `*.txt`; `parse-item.test.ts` snapshots every file
(run `pnpm test -u` once to record new snapshots).

Missing categories (no real copy available yet): stacked currency (e.g. Exalted
Orb), jewel, plain Ctrl+C copy (test derives one from a real Ctrl+Alt+C copy),
non-EN copy (test uses a minimal French header, error path only), unique with
rolled mods on a non-focus base.
