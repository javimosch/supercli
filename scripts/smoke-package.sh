#!/usr/bin/env bash
# Install the packed npm tarball the way a user would, then run it.
# Tests that run from the checkout can't catch a broken published package.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/home/.supercli/adapters" "$tmp/prefix"

cd "$root"
tarball="$tmp/$(npm pack --silent --ignore-scripts --pack-destination "$tmp" | tail -1)"

export HOME="$tmp/home" npm_config_prefix="$tmp/prefix" npm_config_cache="$tmp/cache"
# The update check runs detached and can still be writing during cleanup
export SUPERCLI_NO_NUDGE=1
unset NODE_PATH SUPERCLI_HOME SUPERCLI_SERVER
npm install -g "$tarball" --no-audit --no-fund >/dev/null
sc="$tmp/prefix/bin/sc"
cd "$HOME"

for args in "--version" "skills list --json" "plugins list --json" "commands --json"; do
  # shellcheck disable=SC2086
  if ! out="$("$sc" $args 2>&1)"; then
    printf 'FAIL: sc %s\n%s\n' "$args" "$out" >&2
    exit 1
  fi
  echo "ok: sc $args"
done

# A real custom adapter, so the installed vm2 is exercised too
cat > "$HOME/.supercli/adapters/smoke.js" <<'JS'
async function execute(cmd, flags) { return { echoed: flags.word } }
JS
pkg="$tmp/prefix/lib/node_modules/superacli"
node -e '
  const { execute } = require(process.argv[1] + "/cli/executor")
  execute({ adapter: "smoke", adapterConfig: {} }, { word: "hi" }, {}).then(r => {
    if (r.echoed !== "hi") throw new Error("unexpected adapter result: " + JSON.stringify(r))
    console.log("ok: custom adapter via vm2")
  }).catch(e => { console.error("FAIL: custom adapter:", e.message); process.exit(1) })
' "$pkg"
