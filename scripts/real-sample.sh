#!/usr/bin/env bash
# A few real programs through their bundled plugins, to catch what fake ones can't.
# Needs jq, rg and tree on PATH. Uses a throwaway HOME.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp" SUPERCLI_NO_NUDGE=1 DO_NOT_TRACK=1
cd "$tmp"
printf 'needle in a file\n' > hay.txt
sc() { node "$root/cli/supercli.js" "$@"; }

for plugin in jq ripgrep tree; do sc plugins install "$root/plugins/$plugin/plugin.json" --json >/dev/null; done

check() { # label, expected text, command...
  local label="$1" expected="$2" out
  shift 2
  if ! out="$("$@" 2>&1)" || ! grep -q -- "$expected" <<<"$out"; then
    printf 'FAIL: %s\n%s\n' "$label" "$out" >&2
    exit 1
  fi
  echo "ok: $label"
}
check "jq passthrough" 'jq-' sc jq _ _ --version
check "jq filter" 'needle' sc jq _ _ -R . hay.txt
check "ripgrep search" 'needle in a file' sc ripgrep _ _ needle hay.txt
check "ripgrep version" 'ripgrep' sc ripgrep self version --json
check "tree" 'hay.txt' sc tree _ _ .
