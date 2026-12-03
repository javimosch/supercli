# Stability suite

`npm run stability` is the release gate: offline, one worker, low priority. Budget: under 5 s per
test and 1 minute in total. It needs `npm ci`.

| File | Guards |
|---|---|
| `manifests` | every bundled command can run; plugins load; no new duplicate command names |
| `install` | broken manifests are refused |
| `cli-contract` | JSON, exit codes, structured errors, no prompts |
| `journeys` | install, run, passthrough, upgrade leftovers, update check |
| `sweep` | one command of every configuration shape delivers its arguments |
| `server` | dashboard routes, bad input, server-to-worker sync |
| `parity` | `sc-zig` and `sc-machin` pass arguments like `sc` (set `SC_ZIG`, `SC_MACHIN`; CI does) |

`npm publish` runs it. CI also runs the packaged-install check (`scripts/smoke-package.sh`) on Node
20 and 24, and nightly runs real programs (`scripts/real-sample.sh`).

When a test fails, add the smallest failing case first, then fix.

## Known differences between the CLIs

Not aligned, because changing them would break callers: error codes (a failing program exits 105 in
`sc`, the program's own code in the others; an unknown command is 92 or 85 in `sc`, 90 in
`sc-machin`), JSON response shapes, `sc <ns> <words>` passthrough without `_ _` (not in
`sc-machin`), and `mcp serve` (only `sc-machin`).
