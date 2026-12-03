#!/usr/bin/env bash
# Install the packed npm tarball the way a user would, then run it.
# Tests that run from the checkout can't catch a broken published package.
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
server_pid=""
cleanup() {
  status=$?
  set +e
  if [ -n "$server_pid" ]; then
    kill "$server_pid" 2>/dev/null
    wait "$server_pid" 2>/dev/null
  fi
  rm -rf "$tmp"
  exit "$status"
}
trap cleanup EXIT
mkdir -p "$tmp/home/.supercli/adapters" "$tmp/prefix"

cd "$root"
node scripts/check-package.js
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
# Journey: install a plugin into the packaged CLI and run it
mkdir -p "$HOME/demo"
printf '%s' '{"name":"demo","commands":[{"namespace":"demo","resource":"say","action":"hi","adapter":"process","adapterConfig":{"command":"echo","baseArgs":["journey-ok"]}},{"namespace":"demo","resource":"_","action":"_","adapter":"process","adapterConfig":{"command":"echo","passthrough":true}}]}' > "$HOME/demo/plugin.json"
"$sc" plugins install "$HOME/demo/plugin.json" --json >/dev/null
"$sc" demo say hi --json | grep -q journey-ok
"$sc" demo _ _ kept --flag value --json | grep -q 'kept --flag value'
echo "ok: install and run a plugin"

# Custom adapters need local approval: refused first, then trusted through the CLI
if "$sc" adapters list --json | grep -q '"state":"trusted"'; then echo "FAIL: adapter trusted by default" >&2; exit 1; fi
"$sc" adapters trust smoke --json >/dev/null
echo "ok: adapter approval"
node -e '
  const { execute } = require(process.argv[1] + "/cli/executor")
  execute({ adapter: "smoke", adapterConfig: {} }, { word: "hi" }, {}).then(r => {
    if (r.echoed !== "hi") throw new Error("unexpected adapter result: " + JSON.stringify(r))
    console.log("ok: custom adapter via vm2")
  }).catch(e => { console.error("FAIL: custom adapter:", e.message); process.exit(1) })
' "$pkg"

# The server ships in the same package: start it and load its pages
port="$(node -e 'const s=require("net").createServer().listen(0,()=>{console.log(s.address().port);s.close()})')"
PORT="$port" SUPERCLI_STORAGE_DIR="$tmp/storage" node "$pkg/server/app.js" >"$tmp/server.log" 2>&1 &
server_pid=$!
base="http://127.0.0.1:$port"
for _ in $(seq 1 60); do
  curl -sf -o /dev/null "$base/llms.txt" && break
  sleep 0.5
done
for route in /llms.txt /api /login; do
  if ! curl -sf -o /dev/null "$base$route"; then
    echo "FAIL: server GET $route" >&2
    cat "$tmp/server.log" >&2
    exit 1
  fi
  echo "ok: server GET $route"
done

status="$(curl -s -o /dev/null -w '%{http_code}' "$base/api/config")"
if [ "$status" != 401 ]; then
  echo "FAIL: server answered $status without a key, expected 401" >&2
  exit 1
fi
echo "ok: server refuses requests without a key"
