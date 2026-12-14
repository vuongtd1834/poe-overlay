#!/usr/bin/env bash
# Static anti-ban guard: fails if production code (src/, src-tauri/src/) uses input hooks,
# input injection, process/log reads or session cookies. Docs, plans and tests are not scanned
# (they mention these words as assertions). Also checks CSP/capabilities have no remote hosts.
set -u
cd "$(dirname "$0")/.."

PATTERN='SetWindowsHookEx|SendInput|keybd_event|mouse_event|enigo|rdev|uiohook|robotjs|POESESSID|ReadProcessMemory|OpenProcess|Client\.txt'
fail=0

# Production code only; skip test files and fixtures.
# Allow-list: src-tauri/src/mouse_copy/ is the single opt-in exception (user setting, Off by default):
# a mouse side button sends ONE Ctrl+Alt+C to the focused PoE2 window (1 press = 1 game action).
# Only the hook/injection APIs are exempt there; every other pattern still fails in that folder.
ALLOWED_PREFIX='src-tauri/src/mouse_copy/'
hits=$(grep -rEn --include='*.rs' --include='*.ts' --include='*.tsx' --include='*.json' \
  --exclude='*.test.ts' --exclude='*.test.tsx' --exclude-dir=__tests__ --exclude-dir=__fixtures__ \
  --exclude-dir=fixtures --exclude-dir=tests --exclude-dir=node_modules \
  "$PATTERN" src src-tauri/src public 2>/dev/null \
  | grep -vE "^${ALLOWED_PREFIX}[^:]+:[0-9]+:.*(SetWindowsHookEx|SendInput)" || true)
if [ -n "$hits" ]; then
  echo "anti-ban: forbidden API/word found:"; echo "$hits"; fail=1
fi

# Dependencies must not pull input hooks/injection crates.
dep_hits=$(grep -nEi '^(enigo|rdev|device_query|inputbot|uiohook)' src-tauri/Cargo.toml || true)
if [ -n "$dep_hits" ]; then echo "anti-ban: forbidden crate in Cargo.toml:"; echo "$dep_hits"; fail=1; fi

# Webview CSP must not allow remote hosts (all network goes through Rust).
if grep -E '"csp"' src-tauri/tauri.conf.json | grep -Eq 'https?://(\*|[a-z0-9-]+\.)'; then
  if grep -E '"csp"' src-tauri/tauri.conf.json | grep -Eo 'https?://[^ ;"]+' | grep -Ev 'ipc\.localhost|localhost' | grep -q .; then
    echo "anti-ban: remote host in CSP"; fail=1
  fi
fi

if [ "$fail" -eq 0 ]; then echo "anti-ban check passed"; fi
exit "$fail"
