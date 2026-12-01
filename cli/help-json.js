"use strict";

function buildCapabilities(config, hasServer) {
  const commands = {
    "help-json": { description: "Print the machine-readable command catalog with exit codes" },
    "guide": { description: "Print the agent guide (JSON or --human markdown)" },
    "version": { description: "Print version info as JSON" },
    help: { description: "List namespaces and commands" },
    discover: { description: "Deterministic intent-to-plugin discovery", usage: "supercli discover --intent \"<task>\" [--limit <n>]" },
    config: { subcommands: ["show"] },
    plugins: { subcommands: ["list", "explore", "learn", "install", "remove", "show", "doctor"], description: "Manage local and remote command plugins" },
    mcp: { subcommands: ["list", "add", "tools", "call", "bind", "doctor", "remove"], description: "Manage local MCP server registry and invoke MCP tools" },
    commands: { description: "List all commands" },
    inspect: { description: "Inspect command details", usage: "supercli inspect <ns> <res> <act>" },
    run: { description: "Sync catalog, install plugin, and execute a command", usage: "supercli run <plugin> <resource> <action> [--args]" },
    plan: { description: "Create execution plan", usage: "supercli plan <ns> <res> <act> [--args]" },
    execute: { description: "Execute a stored plan", usage: "supercli execute <plan_id>" },
    skills: {
      description: "Capability docs and SKILL.md catalog workflows",
      subcommands: ["list", "get", "teach", "sync", "search", "providers"]
    },
    telemetry: { description: "Print the anonymous usage payload and on/off state", usage: "supercli telemetry [--off]" },
    feedback: { description: "Report a bug or idea to the shared relay", usage: "supercli feedback <msg> [--kind bug|idea|praise|note] [--context txt]" },
    update: { description: "Self-update via npm (--check exits 5 when a newer version exists)", usage: "supercli update [--check] [--force]" },
    serve: { description: "Foreground HTTP daemon (loopback default, /_health + /_shutdown)", usage: "supercli serve [--host 127.0.0.1] [--port 8320]" },
    daemon: { description: "Daemon lifecycle over the serve HTTP surface", usage: "supercli daemon start|stop|status [--host 127.0.0.1] [--port 8320] — status exits 3 when stopped" },
    onboard: { description: "Install the supercli skill into AI harness dirs — project scope by default, machine scope with --global (supercli-mastery into ~/.agents, ~/.claude, ~/.config/opencode)", usage: "supercli onboard [--global] [--harness a,b] [--target dir] [--detect] [--dry-run] [--force]" },
    offboard: { description: "Remove skill files installed by onboard (same flags, --global supported)", usage: "supercli offboard [--global] [--harness a,b] [--target dir] [--dry-run]" },
    server: { description: "Federation hub client — requires SUPERCLI_SERVER", subcommands: ["status", "plugins", "mcp", "commands", "specs", "openapi", "jobs", "adapters"], usage: "supercli server status  # reachability + auth mode + your client_id" }
  }
  if (hasServer) commands.sync = { description: "Sync local config from SUPERCLI_SERVER" }
  if (config.features?.ask || process.env.OPENAI_BASE_URL) commands.ask = { description: "Execute natural language queries", usage: "supercli ask \"<query>\"" }

  return {
    version: "1.0",
    name: "supercli",
    description: "Config-driven, AI-friendly dynamic CLI",
    what_is_supercli: "A deterministic capability router that exposes namespace.resource.action commands, plugin-installed capabilities, MCP tool bindings, and SKILL.md-based skill docs.",
    agent_onboarding: {
      discovery_sequence: [
        "supercli --json",
        "supercli --help-json",
        "supercli discover --intent \"<task>\" --json",
        "supercli plugins learn <name> --json",
        "supercli plugins install <name>",
        "supercli commands --query <keyword> --limit 50 --json",
        "supercli inspect <namespace> <resource> <action> --json"
      ],
      fallback_rule: "If a command is not found, use discover/plugins explore/plugins learn before retrying.",
      no_llm_discovery: true
    },
    token_optimization: {
      context_mode: "Use supercli MCP context-mode when calling supercli CLI commands that produce verbose output (e.g., supercli commands, supercli plugins explore). SuperCLI has thousands of plugins, so command output can be large. Context-mode reduces token usage by up to 98% by indexing content instead of showing it in conversation.",
      when_to_use: ["supercli commands (thousands of plugins)", "supercli plugins explore", "supercli commands --query <keyword>", "Any supercli command with large output", "Repeated searches across plugins"],
      quick_start: "sc mcp call --mcp-server context-mode --tool ctx_batch_execute --input-json '{\"commands\": [{\"label\": \"Commands\", \"command\": \"supercli commands --json\"}], \"queries\": [\"<search terms>\"]}' --json",
      learn_more: "supercli skills teach context-mode:quickstart"
    },
    commands,
    namespaces: [...new Set((config.commands || []).map(c => c.namespace))],
    total_commands: (config.commands || []).length,
    output_formats: ["json", "human", "compact"],
    flags: {
      "--json": "Force JSON output",
      "--human": "Force human-readable output",
      "--compact": "Compressed JSON for token optimization",
      "--schema": "Show input/output schema for a command",
      "--help-json": "Machine-readable capability discovery",
      "--show-dag": "Include execution DAG in output",
      "--format": "Output format for selected commands",
      "--server": "Boot the management server (dashboard + /api/* JSON routes) on $PORT (default 3000) — the federation hub workers point SUPERCLI_SERVER at"
    },
    exit_codes: {
      "0": "success",
      "3": "steady_state — daemon status: stopped; not an error",
      "5": "update available (supercli update --check)",
      "91": "safety_violation",
      "100": "external_failure — e.g. daemon start health-timeout",
      "82": "validation_error",
      "85": "invalid_argument",
      "92": "resource_not_found",
      "105": "integration_error",
      "110": "internal_error"
    }
  }
}

module.exports = { buildCapabilities }
