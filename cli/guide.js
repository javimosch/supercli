"use strict";

const CLI_VERSION = "1.0";

function buildGuide() {
  return {
    version: CLI_VERSION,
    one_liner: "Capability router that wraps external CLIs behind namespace.resource.action commands — discover, inspect, plan, execute",
    model: "SuperCLI is a deterministic capability router, not an LLM. It wraps external CLIs behind a uniform namespace.resource.action interface. Plugins declare their commands in plugin.json manifests; the Node.js sc reads ~/.supercli/ config and a remote server (SUPERCLI_SERVER) to discover and dispatch them. No inference, no guessing — the agent discovers commands, inspects their schema, plans execution, then runs. Three implementations exist (sc-zig, sc Node.js, sc-machin) sharing the same lockfile and JSON envelope shapes. The Node.js sc is the reference implementation with the full adapter set (MCP client, HTTP adapter, plugin install).",
    loop: [
      "sc plugins explore --name <topic>  # find plugins by keyword",
      "sc plugins install <name>           # install a plugin",
      "sc commands --query <keyword>       # list matching commands",
      "sc inspect <ns> <res> <act>         # inspect command schema",
      "sc plan <ns> <res> <act>            # preview execution plan",
      "sc <ns> <res> <act> --flag val      # execute command",
    ],
    concepts: {
      plugin: "A directory under plugins/ with plugin.json (manifest + commands) and meta.json (description + tags). Each command has namespace, resource, action, adapter, adapterConfig, and args.",
      lockfile: "~/.supercli/plugins/plugins.lock.json — the installed-plugin registry. sc reads this to discover commands. With SUPERCLI_SERVER set, sc also syncs remote plugins.",
      adapter: "The execution backend for a command. 'process' runs an external binary. 'mcp' calls an MCP server tool. 'http' calls an HTTP endpoint. The adapter config includes the binary name, base args, and missingDependencyHelp.",
      namespace_browse: "sc <ns> with no resource/action lists all commands in that namespace. sc <ns> <res> lists actions under that resource.",
      passthrough: "A plugin can declare a passthrough command (resource='_', action='_') that forwards all args to the underlying binary verbatim.",
      server: "SUPERCLI_SERVER env var points to a remote supercli server for centralized plugin management, MCP registry, and CLI adapters. Host one with 'sc --server' (PORT env, default 3000). Optional — sc works fully offline with local plugins.",
    },
    commands: {
      "help-json": "Print the machine-readable command catalog with exit codes",
      "guide": "Print this agent guide (JSON by default, --human for markdown)",
      "version": "Print version info as JSON",
      "commands": "List all available commands, optionally filtered by --query",
      "inspect": "Show the schema for a specific namespace.resource.action command",
      "plugins": "Subcommands: list, explore, install, remove, show, learn, doctor",
      "discover": "Find plugins for a task via --intent",
      "plan": "Create an execution plan for a command or intent",
      "act": "Execute a workflow of commands",
      "skills": "SKILL.md catalog: list, get, teach, sync, search",
      "mcp": "MCP server registry: list, add, tools, call, bind, doctor, remove",
      "serve": "Foreground HTTP daemon — loopback default, GET /_health (open), POST /_shutdown (token-gated off-loopback, token at ~/.supercli/shutdown.token)",
      "daemon": "start|stop|status [--host 127.0.0.1] [--port 8320] — lifecycle over serve's HTTP surface; status exits 3 when stopped",
      "server": "Federation hub client (needs SUPERCLI_SERVER): status probes reachability/auth, plugins|mcp|commands|specs|openapi|jobs|adapters manage the hub",
      "telemetry": "Print the anonymous usage payload and on/off state (--off persists opt-out)",
      "feedback": "feedback <msg> [--kind] [--context] — report a bug or idea to the shared relay",
      "update": "update [--check] [--force] — self-update via npm (--check exits 5 when newer)",
    },
    examples: [
      "sc plugins explore --name memory  # find memory-related plugins",
      "sc plugins install agentmemory-cli  # install a plugin",
      "sc commands --query json  # list commands matching 'json'",
      "sc inspect rtk git status  # inspect the rtk.git.status command schema",
      "sc plan rtk git status  # preview the execution plan",
      "sc rtk git status  # execute the command",
      "sc daemon start && sc daemon status  # start bookkeeper daemon; status exits 0 running / 3 stopped",
    ],
    gotchas: [
      "SUPERCLI_SERVER is optional — sc works fully offline with local plugins, but server-only features (sync, remote plugins) need it set",
      "The config cache at ~/.supercli/ may be stale — run 'sc sync' to refresh from the server",
      "Flags use --flag value (space-separated), not --flag=value",
      "If sc is too slow for repeated calls, switch to sc-zig (faster, single binary)",
      "If sc-zig crashes or is missing a feature, fall back to sc (Node.js) — the reference implementation",
      "Use context-mode MCP tool for large outputs (sc commands has thousands of plugins) to reduce token usage by up to 98%",
      "Telemetry consolidates in ~/.supercli/telemetry.jsonl and flushes at most once per hour as one batched POST — disable: SUPERCLI_TELEMETRY=0, DO_NOT_TRACK=1, or `sc telemetry --off`. Inspect: `sc telemetry`",
      "sc updates via npm (`sc update` → npm install -g superacli@latest) — the npm registry is the version endpoint; SUPERCLI_UPDATE_URL overrides it for tests. Update nudge prints once per new version, disable: SUPERCLI_NO_NUDGE=1",
      "sc daemon manages the bookkeeper serve on 127.0.0.1:8320 — it is NOT the MCP daemon. The MCP server pool is a different daemon: sc mcp daemon",
      "The only daemon path is 'sc daemon start' → detached 'sc serve' — the legacy 'node cli/daemon.js --daemon' entry was removed (no /_health, invisible to status/stop)",
      "sc daemon status exits 3 when stopped — branch on the exit code, not JSON parsing",
      "daemon status health_hits_external counts /_health probes NOT from sc itself (curl, monitors) — the signal for whether anything uses the serve surface",
      "Three 'server' surfaces, different things: 'sc --server' = management dashboard+API (:3000), 'sc serve' = daemon probes only (:8320), 'sc mcp daemon' = MCP pool (unix socket)",
      "Federation: hub runs 'sc --server'; workers set SUPERCLI_SERVER=http://hub:3000 and SUPERCLI_API_KEY — 'sc sync' pulls config down, 'sc daemon start' ships job logs up to /api/jobs",
    ],
  };
}

// Renders buildGuide() — the JSON guide is the single source of truth; the
// human flavor can never drift from it.
function buildGuideHuman() {
  const g = buildGuide();
  const lines = [
    "# supercli — agent guide",
    "",
    g.one_liner + ".",
    "",
    "## Model",
    "",
    g.model,
    "",
    "## Loop",
    "",
    ...g.loop.map((l) => `  ${l}`),
    "",
    "## Commands",
    "",
  ];
  const width = Math.max(...Object.keys(g.commands).map((k) => k.length));
  for (const [name, desc] of Object.entries(g.commands)) {
    lines.push(`  ${name.padEnd(width)}  ${desc}`);
  }
  lines.push("", "  --server     Boot management dashboard+API on $PORT (default 3000)", "", "## Examples", "");
  for (const ex of g.examples) lines.push(`  ${ex}`);
  lines.push("", "## Gotchas", "");
  for (const gotcha of g.gotchas) lines.push(`- ${gotcha}`);
  lines.push("");
  return lines.join("\n");
}

module.exports = { buildGuide, buildGuideHuman, CLI_VERSION };
