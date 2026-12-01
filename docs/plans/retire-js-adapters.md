# Custom JavaScript adapters: run them in `cell`, retire `vm2`

Status: accepted 2026-12-01. Replaces the earlier plan to retire JavaScript adapters altogether.
**`vm2` is deprecated. It will be removed no earlier than 2027-03-01.**

Adapters stay. Each run becomes a separate Node process inside a
[`cell`](https://github.com/javimosch/cell) jail, exchanging JSON over stdin and stdout.
SuperCLI stays a gateway to non-interactive programs: a custom adapter is one more program.

```text
Now:     manifest → adapter name → .js file → vm2 inside the SuperCLI process
Target:  manifest → adapter name → .js file → cell → node runner.js (JSON in, JSON out)
```

## What was checked (cell v0.6.0 release binary, Linux x86_64)

| Check | Result |
|---|---|
| Release checksum, `--version` | Match |
| Starts on ubuntu:20.04, Debian bullseye, Alpine, node:20-slim (in Docker) | Yes |
| `tests/threat.sh` on the host | 57/57. Not run inside Docker by us |
| Test adapter, host and Docker (root and `node`) | Returns its result; host secret file and env var not readable; its folder read-only; no network |
| Child processes | Allowed, inside the jail |
| SuperCLI process-tree timeout on a spinning adapter (host; Docker with a locally built cell) | Stopped, no leftovers found |
| `--egress-only` with Node 24.3 and `NODE_USE_ENV_PROXY=1` | Allowed host works, other host denied and logged |
| Same with Node 20.20 | No connection, even to the allowed host |
| Payload exiting 91 | Passes through as 91; only the audit `outcome` tells it apart from a jail failure |

Not checked: `--credential`, `http`/`https` modules through the proxy, other Node versions,
loading npm packages, concurrency, per-run overhead with Node.

## Design

### Runner
- SuperCLI ships a small `runner.js`. It reads `{cmd, flags, context}` from stdin, loads the
  adapter, calls `execute`, and writes one JSON result. `console.*` goes to stderr.
- The adapter file format (`execute(cmd, flags, context)`) doesn't change.
- `context` becomes plain data, containing only `server`. `context.config` is **not** passed:
  configuration can hold credentials. Live objects can't cross the boundary. **Breaking.**
- Launch it through the `process` adapter code, using stdin input, the output limit and the
  process-tree timeout. `cell` has no timeout flag.
- Use one audit file per run. Read its `outcome` to tell jail failures from adapter failures.

### What the jail sees
- Read-only: the Node installation, the runner, and a staging folder holding only that adapter
  and its packages.
- Never: the home folder, `~/.supercli`, server storage, or the project folder.
- `--strict-writes`; scratch space only. No environment variables by default.
- `--pids` and `--mem` (from `@memory`; find a floor that Node can start with).

### Permissions are granted locally
An adapter may be synced from a server or come from a project folder, so **its header must not
grant itself anything**.
- Default: `--net none`.
- The header may *request* hosts or variables. A local command (for example
  `sc adapters allow <name> --egress api.example.com`) grants them, stored outside the project
  with a hash of the adapter file and its packages. A change revokes the grant.
- Selected hosts use `--net proxy --egress-only`, and need a Node version known to work with
  `NODE_USE_ENV_PROXY`. Refuse with a clear error otherwise.
- No `--net host` without its own explicit grant.
- Secrets: prefer `--credential` once verified (the adapter must send plain HTTP through the
  proxy). `--env` puts the value inside the jail.
- `@network` changes meaning. In vm2 it affected loading external packages, not network access.
  Don't map it to a grant.

### Fail closed
- If `cell` is missing, too old or can't start, return a typed error. Never fall back silently.
- Only an operator setting, for example `SUPERCLI_ADAPTER_SANDBOX=off`, runs adapters
  unsandboxed. Print a warning to stderr. Adapter files and server settings can't set it.
- Resource limits aren't always enforced (none in our Docker test). `cell` has no
  "require limits" flag, so probe at startup and read the audit `cgroup` field. Servers should
  refuse by default when limits are required but unavailable.

### Getting `cell`
- Don't bundle it in the npm package (about 6 MB, one platform).
- `sc adapters setup` downloads a pinned release. The expected SHA-256 lives **in SuperCLI's
  source**, not only in the file published beside the binary.
- An existing `cell` can be used if its version is supported.

## Limits to document

| Limit | Effect |
|---|---|
| Linux x86_64 only | macOS, Windows and ARM64 need the unsandboxed setting, or lose custom adapters |
| Shared kernel | For semi-trusted code, not actively hostile code |
| Docker | Needs `seccomp=unconfined` and `apparmor=unconfined`, weakening the **container's** protection |
| Docker `/proc` | The jail sees container-wide processes; per cell's notes, including their arguments. Keep secrets out of arguments |
| Proxy | Proxy-aware HTTP/HTTPS only. HTTPS tunnels are metered, not inspected: data can leave through an allowed host |
| Binary | Static glibc build; a musl build is still open in cell |
| Jail filesystem | Review which host system paths cell exposes read-only before relying on it for secrecy |

## Server

- Server-context adapters use the same runner.
- Running the server in Docker with relaxed profiles affects the whole server container.
  Proposed: document a separate runner container, and keep server adapters off unless the
  operator enables them and `cell` works.
- **Harden package installation.** The jail protects execution only. Installing an adapter's
  packages needs its own review: strict input validation, no shell, and lifecycle scripts either
  disabled or run inside a jail.

## Phases

| Phase | Deliverable | Ready when | Rough effort |
|---|---|---|---|
| 0 | Fix the package, lazy-load `vm2`, safe sync | Done (1.32.2) | — |
| 1 | `process` gaps: stdin, timeouts, output limit | Done (1.32.3) | — |
| 2. Verify and harden | The unchecked items above; threat tests in Docker. Package installation hardening and local approval are done (1.35.0) | Results recorded; blockers listed | 1–2 days |
| 3. Opt-in runner | Runner, staging, fail-closed errors, local grants, setup command; `SUPERCLI_ADAPTER_RUNTIME=cell` | Tests with a real `cell` cover isolation, grants, timeouts and exit codes in CI on Linux x86_64 | 4–7 days |
| 4. Default | `cell` by default in the CLI and server; warn on `vm2` use; migration guide | An example adapter with packages and network access migrates; JSON output stays valid | 3–5 days |
| 5. Remove | Drop `vm2` and the old runtime in a major release | Not before 2027-03-01, and only after one released version with `cell` as default | 1–2 days |

Estimates are rough and exclude changes needed in `cell` and the notice period.

## Decisions (2026-12-01)

1. Platforms without `cell` support run adapters only with the explicit unsandboxed setting.
2. `context.config` is no longer passed to adapters.
3. Server adapters stay off unless the operator enables them and `cell` works.
4. Notice before removing `vm2`: 90 days, ending 2027-03-01.

5. Local adapters require approval even before `cell` is the default. Implemented in 1.35.0:
   `sc adapters trust <name>`. It covers the adapter file only; phase 3 extends grants to packages,
   hosts and variables.

## Not included

A new plugin language, automatic code conversion, protection against kernel exploits,
redesign of the other adapters.
