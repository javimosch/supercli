#!/usr/bin/env bash
# Run a built Linux binary on an old glibc distro and on a minimal musl one.
# Usage: ./smoke-linux.sh ./sc-machin
set -euo pipefail
bin="$(realpath "${1:?usage: $0 /path/to/sc-machin}")"

for image in ubuntu:20.04 alpine:3.20; do
  docker run --rm -v "$bin:/sc:ro" -e SUPERCLI_TELEMETRY=0 -e HOME=/tmp/home "$image" sh -ec '
    mkdir -p $HOME/.supercli/plugins
    printf "%s" "{\"version\":1,\"installed\":{\"demo\":{\"name\":\"demo\",\"commands\":[{\"namespace\":\"demo\",\"resource\":\"say\",\"action\":\"hello\",\"adapter\":\"process\",\"adapterConfig\":{\"command\":\"echo\",\"baseArgs\":[\"smoke-ok\"]},\"args\":[]}]}}}" > $HOME/.supercli/plugins/plugins.lock.json
    /sc --version >/dev/null
    /sc commands --json | grep -q demo
    /sc demo say hello --json | grep -q smoke-ok
    echo "{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{}}" | /sc mcp serve | grep -q protocolVersion'
  echo "ok: $image"
done
