# Retire in-process JavaScript adapters

SuperCLI is a gateway to non-interactive CLIs. Custom behaviour should be another CLI, wrapped by
`plugin.json` with the `process` adapter. No new adapter protocol.

> SuperCLI connects to CLIs; it doesn't host their code.

## Scope

| Area | Work |
|---|---|
| CLI | Remove local JS loading and `vm2` from `cli/executor.js`; remove CLI adapter sync |
| Server | Remove adapter routes, service, editor, package and test screens; clean up links and the command editor |
| Package | Drop `vm2`; check for dependencies that become unused |
| Tests, docs | Update executor, sync and server tests and the adapter docs |

Proposed: don't replace server-side code execution. Central execution can be a CLI, HTTP API or MCP server.

## Phases

| Phase | Deliverable | Status |
|---|---|---|
| 0. Urgent | Restore dependencies, lazy-load `vm2`, safe sync, packaged-install check | Released in 1.32.2 |
| 1. Close gaps | `stdinArg`, process-tree timeouts, output limit | Implemented, unreleased |
| 2. Deprecate | Warnings that keep JSON output intact, command to export and list adapters without running them, migration example, review of command approval | Not started |
| 3. Remove | Major release without JS adapters or `vm2` | At least 90 days (proposed) and one released version with warnings after phase 2 |

## Follow-ups

- Declare which non-zero exit codes mean "findings", to replace per-plugin shell wrappers.
- `stdinArg` and the output limit exist only in the Node.js CLI.

## Open decisions

1. Remove server-run JavaScript entirely? (proposed: yes)
2. Notice period: is 90 days right?
3. Should project-level and server-supplied command definitions need explicit approval?

## Not included

Sandboxing, a new plugin language, automatic code conversion, redesigning other adapters.

Migration is manual: adapters may depend on live `context` objects or server-installed packages.
`process` runs trusted code with the user's permissions; it is not a sandbox.
