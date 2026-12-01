#!/usr/bin/env bash
# Build a portable, static Linux sc-machin inside Alpine (native musl).
# Mixing glibc headers into musl-gcc doesn't compile, and a glibc build only
# starts on distros at least as new as the build host.
#
# Usage: ./build-linux-static.sh /path/to/machin
#   The machin binary must match the host architecture (its releases are static).
set -euo pipefail
cd "$(dirname "$0")"
machin_bin="$(realpath "${1:?usage: $0 /path/to/machin}")"

docker run --rm \
  -v "$PWD:/src" -v "$machin_bin:/usr/local/bin/machin:ro" -w /src \
  -e OWNER="$(id -u):$(id -g)" \
  alpine:3.20 sh -ec '
    apk add -q --no-progress bash build-base linux-headers openssl-dev openssl-libs-static
    trap "chown -R $OWNER /src" EXIT
    bash build.sh --static
    strip sc-machin'
