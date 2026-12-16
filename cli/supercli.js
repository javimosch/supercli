#!/usr/bin/env node

"use strict";

try {
  require("dotenv").config({ quiet: true });
} catch (e) {
  // dotenv not installed, proceed without .env loading
}
const { loadConfig, syncConfig, showConfig, setMcpServer, removeMcpServer, listMcpServers, upsertCommand, getClientId } = require("./config");
const { handleMcpRegistryCommand } = require("./mcp-local");
const { handlePluginsCommand } = require("./plugins-command");
const { handleServerCommand } = require("./server-command");
const { handleAdaptersCommand } = require("./adapter-trust");
const { handleRunCommand } = require("./run");
const { handleHarnessOnboard, handleHarnessOffboard } = require("./harness-onboard");
const { handleAskCommand } = require("./ask");
const { handlePlanIntentCommand } = require("./plan-intent");
const { handleActCommand } = require("./act");
const { handleReviewCommand } = require("./review");
const { handleSkillsCommand } = require("./skills");
const { findNamespacePassthrough } = require("./namespace-passthrough");
const { discoverPluginsByIntent } = require("./discover");
const { startDaemon, stopDaemon, getDaemonStatus, writeLog } = require("./daemon");
const { buildCapabilities } = require("./help-json");

const { CLI_VERSION, parseArgs, userFlags, readStdin } = require("./arg-parser");
const { requireValueFlags, validateCommandArguments } = require("./argument-validation");
const { makeOutput, makeOutputError, outputHumanTable, makeStreamEmitter } = require("./output");
const { displayJsonHelp, displayComprehensiveHelp, renderTopLevelHelp } = require("./help");
const { handleCommandsQuery, handleInspect, handleSchema, handleNamespaceBrowse } = require("./commands-handler");
const { handleExecute, handlePlan, handleExecutePlan } = require("./execute-handler");
const { buildGuide, buildGuideHuman } = require("./guide");
const telemetry = require("./telemetry");
const { sendFeedback } = require("./feedback");
const selfupdate = require("./selfupdate");

const SERVER = process.env.SUPERCLI_SERVER;
const hasServer = !!SERVER;
const { flags, positional, rawArgs } = parseArgs(process.argv.slice(2));
const humanMode = !!flags.human;
const compactMode = !!flags.compact;
const output = makeOutput({ humanMode, compactMode });
const outputError = makeOutputError({ humanMode, compactMode });

// Telemetry verbs distinguish lifecycle subcommands: daemon-start/stop/status
// and mcp-daemon (the MCP pool daemon — a different daemon from `sc daemon`).
const telemetryVerb = positional[0] === "daemon" ? `daemon-${positional[1] || "status"}`
  : positional[0] === "mcp" && positional[1] === "daemon" ? "mcp-daemon"
  : positional[0] || "none";
telemetry.init(telemetryVerb);
selfupdate.nudge(positional[0] || "none");

function requireServer(message) {
  if (hasServer) return true;
  outputError({ code: 85, type: "invalid_argument", message: message || "This command requires SUPERCLI_SERVER.", recoverable: false });
  return false;
}

async function main() {
  try {
    // --server and --version are SuperCLI's only when no command was typed;
    // otherwise they belong to the program being run
    const bare = positional.length === 0;
    if (bare && flags.server) { require("../server/app.js"); return; }

    const stdinData = await readStdin();
    if (stdinData) {
      for (const [k, v] of Object.entries(stdinData)) {
        if (!flags[k] && k !== "_stdin") flags[k] = v;
      }
    }

    if (bare && flags.version) {
      if (humanMode) {
        console.log(`SuperCLI v${CLI_VERSION}`);
        console.log("Implementation: JavaScript (Node.js)");
        console.log("Binary: supercli");
      } else {
        output({ name: "SuperCLI", implementation: "JavaScript", version: CLI_VERSION, node_version: process.version, binary_name: "supercli" });
      }
      return;
    }

    // Namespace passthrough check (before --help so e.g. "cline --help" passes through)
    {
      const config = await loadConfig(SERVER);
      const passthrough = findNamespacePassthrough(config, positional, rawArgs);
      if (passthrough) {
        const start = Date.now();
        const { execute } = require("./executor");
        const result = await execute(passthrough.command, { __rawArgs: passthrough.passthroughArgs, __passthroughInteractive: humanMode && process.stdout.isTTY }, {
          server: SERVER || "", config,
          onStreamEvent: passthrough.command.adapterConfig?.stream === "jsonl"
            ? makeStreamEmitter(`${passthrough.namespace}.passthrough`, { humanMode, output }) : null,
        });
        const envelope = { version: "1.0", command: `${passthrough.namespace}.passthrough`, duration_ms: Date.now() - start, data: result };
        if (humanMode && result && typeof result === "object" && result.passthrough === true) return;
        if (humanMode && result && typeof result === "object" && typeof result.raw === "string") { console.log(result.raw); } else { output(envelope); }
        return;
      }
    }

    if (flags.help) {
      if (humanMode || flags.human) displayComprehensiveHelp();
      else output(displayJsonHelp());
      return;
    }

    if (flags["help-json"]) {
      const config = await loadConfig(SERVER);
      output(buildCapabilities(config, hasServer));
      return;
    }

    if (positional.length === 0) {
      if (!humanMode) {
        output({
          version: "1.0", mode: "agent_bootstrap", name: "supercli",
          what_is_supercli: "Capability router that wraps external CLIs behind namespace.resource.action commands. Workflow: discover → learn → inspect → plan → execute.",
          core_capabilities: ["commands", "plugins", "mcp", "skill_docs", "ask"],
          capabilities: {
            discover: { type: "deterministic", description: "Keyword matching against plugin metadata", llm: false },
            ask: { type: "llm_suggestions", description: "Natural language to command suggestions (no execution)", llm: true },
            run: { type: "one-shot", description: "Sync catalog, install plugin, execute command" },
            skills: { type: "documentation", description: "Agent-facing skill documents" },
            plugins: { type: "discovery", description: "Plugin management and discovery" },
            commands: { type: "query", description: "Query available commands" },
            inspect: { type: "introspection", description: "View command schema" },
            plan: { type: "workflow_or_preview", description: "Intent-level workflow plan: sc plan \"<intent>\" returns a DAG of commands with dependencies. Or single-command preview: sc plan <ns> <res> <act>" },
            act: { type: "execution", description: "Execute a plan from sc plan: sc act --file plan.json | cat plan.json | sc act | sc act '<json>'" },
            review: { type: "audit", description: "Review results from sc act: audit trail, failure analysis, rollback audit, optional LLM-powered fix suggestions" },
          },
          first_steps: [
            { command: "supercli run <plugin> <resource> <action>", purpose: "One-shot: sync catalog, install plugin, execute command" },
            { command: "supercli --version", purpose: "Check supercli version and implementation language" },
            { command: "supercli --help-json", purpose: "View full CLI reference with exit codes and output formats" },
            { command: "supercli onboard --detect", purpose: "Install supercli skill into your AI harness directory" },
            { command: 'supercli discover --intent "<task>" --json', purpose: 'Find plugins and commands for a task' },
            { command: "supercli plugins explore --name <tool> --json", purpose: "Search plugin registry by keyword" },
            { command: "supercli plugins learn <name> --json", purpose: "Get detailed plugin metadata and commands" },
            { command: "supercli commands --query <keyword> --limit 50 --json", purpose: "Query available commands across all plugins" },
            { command: "supercli inspect <namespace> <resource> <action> --json", purpose: "View command schema — args, types, positional markers" },
            { command: "supercli plan <namespace> <resource> <action> --<args>", purpose: "Preview execution steps and risk before running" },
            { command: "supercli skills sync --json", purpose: "Index skill documents from all providers" },
            { command: "supercli skills list --catalog --limit 10 --json", purpose: "Browse available skill documents" },
            { command: "supercli skills search --query <topic> --json", purpose: "Find a skill document by topic" },
            { command: "supercli skills get supercli:supercli-mastery", purpose: "Read the supercli mastery skill — full agent workflow, exit codes, navigation" },
            { command: "supercli skills get easyredmine-cli:quickstart", purpose: "Example: load a plugin's skill document" },
            { command: "supercli skills get context-mode:quickstart", purpose: "Learn context-mode for large codebase analysis" },
          ],
          token_optimization: {
            context_mode: "Use supercli MCP context-mode for large command outputs.",
            quick_start: "supercli mcp call --mcp-server context-mode --tool ctx_batch_execute --input-json '{\"commands\":[{\"label\":\"Commands\",\"command\":\"supercli commands --json\"}],\"queries\":[\"<terms>\"]}' --json",
          },
          server: {
            configured: !!SERVER,
            url: SERVER || null,
            dashboard: SERVER ? `${SERVER.replace(/\/$/, "")}/` : null,
            index: SERVER ? `${SERVER.replace(/\/$/, "")}/api` : null,
            probe: "supercli server status — checks reachability, auth mode, your client_id",
            role: "federation hub — sc sync pulls config down, sc daemon ships job logs up; host one with 'supercli --server'",
          },
          alternatives: [
            { name: "sc-zig", binary: "sc-zig", language: "Zig", strengths: ["faster startup", "single binary", "no Node.js runtime needed"], install: "curl -sSL https://github.com/javimosch/supercli/releases/download/v0.1.0-zig/install.sh | bash -s -- --path ~/.local/bin", note: "Use when you need speed or lack Node.js. Delegates plugin installs to Node.js sc." },
            { name: "sc-machin", binary: "sc-machin", language: "MFL (machin)", strengths: ["MCP server (mcp serve)", "single binary", "built-in skills.match tool", "built-in rtk passthrough"], install: "cd supercli-machin-cli && bash build.sh", note: "Use when you need an MCP server exposing all SuperCLI commands to AI agents. See skill: sc-machin-mcp" },
          ],
        });
        return;
      }
      const config = await loadConfig(SERVER);
      renderTopLevelHelp(config, { humanMode, output, hasServer });
      return;
    }

    if (positional[0] === "help") {
      const config = await loadConfig(SERVER);
      renderTopLevelHelp(config, { humanMode, output, hasServer });
      return;
    }

    // ----- cli-spec positional commands (help-json, guide, version) -----
    if (positional[0] === "help-json") {
      const config = await loadConfig(SERVER);
      output(buildCapabilities(config, hasServer));
      return;
    }
    if (positional[0] === "guide") {
      if (humanMode) {
        console.log(buildGuideHuman());
      } else {
        output(buildGuide());
      }
      return;
    }
    if (positional[0] === "version") {
      if (humanMode) {
        console.log(`SuperCLI v${CLI_VERSION}`);
        console.log("Implementation: JavaScript (Node.js)");
        console.log("Binary: supercli");
      } else {
        output({ name: "SuperCLI", implementation: "JavaScript", version: CLI_VERSION, node_version: process.version, binary_name: "supercli" });
      }
      return;
    }

    if (positional[0] === "telemetry") {
      output(telemetry.cmdTelemetry(!!flags.off));
      return;
    }

    if (positional[0] === "feedback") {
      const message = positional.slice(1).join(" ");
      if (!message.trim()) {
        outputError({ code: 85, type: "invalid_argument", message: "Usage: sc feedback <message> [--kind bug|idea|praise|note] [--context txt]", recoverable: false });
        return;
      }
      const r = await sendFeedback({ message, kind: flags.kind ? String(flags.kind) : "note", context: flags.context ? String(flags.context) : "" });
      output({ ok: true, data: r });
      return;
    }

    if (positional[0] === "update") {
      await selfupdate.handleUpdate(flags);
      return;
    }

    if (positional[0] === "_update-refresh") {
      await selfupdate.refreshCache();
      return;
    }

    if (positional[0] === "config") {
      if (positional[1] === "show") { output(await showConfig()); return; }
      outputError({ code: 85, type: "invalid_argument", message: "Unknown config subcommand. Use: show", recoverable: false });
      return;
    }

    if (positional[0] === "ask") {
      const config = await loadConfig(SERVER);
      await handleAskCommand({ positional, config, flags, context: { server: SERVER || "", config }, humanMode, output, outputError });
      return;
    }

    if (hasServer && positional[0] === "sync") {
      const result = await syncConfig(SERVER);
      output({ ok: true, message: "Config synced", server_plugins: result.server_plugins || null, cli_adapters: result.cli_adapters || null });
      return;
    }

    if (positional[0] === "mcp") {
      await handleMcpRegistryCommand({ positional, flags, humanMode, output, outputHumanTable, outputError, setMcpServer, removeMcpServer, listMcpServers, loadConfig, executeCommand: require("./executor").execute, upsertCommand, serverUrl: SERVER || "" });
      return;
    }
    if (positional[0] === "plugins") {
      if (positional[1] === "explore") requireValueFlags(flags, ["name", "tags", "source", "limit", "offset"]);
      await handlePluginsCommand({ positional, flags, humanMode, output, outputHumanTable, outputError }); return;
    }
    if (positional[0] === "adapters") { await handleAdaptersCommand({ positional, humanMode, output, outputError }); return; }
    if (positional[0] === "server")  { await handleServerCommand({ positional, flags, humanMode, output, outputHumanTable, outputError }); return; }
    if (positional[0] === "onboard") { await handleHarnessOnboard({ positional, flags, humanMode, output, outputError }); return; }
    if (positional[0] === "offboard") { await handleHarnessOffboard({ positional, flags, humanMode, output, outputError }); return; }

    if (positional[0] === "discover") {
      requireValueFlags(flags, ["intent", "limit"]);
      output(discoverPluginsByIntent(flags.intent ? String(flags.intent) : "", { limit: flags.limit }));
      return;
    }

    if (positional[0] === "run") {
      await handleRunCommand({ positional, flags, humanMode, output, outputError });
      return;
    }

    if (positional[0] === "skills") {
      const config = await loadConfig(SERVER);
      handleSkillsCommand({ positional, flags, config, humanMode, output, outputHumanTable, outputError });
      return;
    }

    if (positional[0] === "serve") {
      const { handleServe } = require("./serve");
      const { daemonMain } = require("./daemon");
      await handleServe(flags, { runLoop: () => daemonMain().catch((e) => console.error("daemon loop:", e)) });
      return;
    }

    if (positional[0] === "daemon") {
      const sub = positional[1] || "status";
      const r = sub === "start"  ? await startDaemon(flags)
              : sub === "stop"   ? await stopDaemon(flags)
              : sub === "status" ? await getDaemonStatus(flags)
              : null;
      if (r === null) {
        outputError({ code: 85, type: "invalid_argument", message: "Unknown daemon subcommand. Use: start|stop|status", recoverable: false });
        return;
      }
      if (!r.ok) { outputError(r.error); return; }
      delete r.code;
      output(r);
      if (sub === "status" && r.daemon === "stopped") process.exitCode = 3;
      return;
    }

    if (positional[0] === "commands") {
      requireValueFlags(flags, ["namespace", "resource", "action", "query", "limit", "offset"]);
      const config = await loadConfig(SERVER);
      handleCommandsQuery(config, flags, { humanMode, output, outputError, outputHumanTable });
      return;
    }

    if (positional[0] === "inspect") {
      const config = await loadConfig(SERVER);
      handleInspect(config, positional, { humanMode, output, outputError });
      return;
    }

    if (positional[0] === "plan") {
      // Dual-mode: `sc plan "<intent>"` (1 positional) = intent-level workflow plan
      //             `sc plan <ns> <res> <act>` (3+ positionals) = single-command preview
      if (positional.length === 2) {
        const config = await loadConfig(SERVER);
        await handlePlanIntentCommand({ positional, config, flags, context: { server: SERVER || "", config }, humanMode, output, outputError });
        return;
      }
      if (positional.length < 4) {
        outputError({ code: 85, type: "invalid_argument", message: 'Usage: supercli plan "<intent>"  OR  supercli plan <namespace> <resource> <action> [--args]', recoverable: false });
        return;
      }
      const config = await loadConfig(SERVER);
      const cmd = config.commands.find((c) => c.namespace === positional[1] && c.resource === positional[2] && c.action === positional[3]);
      if (!cmd) { outputError({ code: 92, type: "resource_not_found", message: `Command ${positional[1]}.${positional[2]}.${positional[3]} not found`, suggestions: ["Run: supercli commands"] }); return; }
      await handlePlan(cmd, userFlags(flags), { SERVER, hasServer, humanMode, output, outputError });
      return;
    }

    if (positional[0] === "act") {
      const config = await loadConfig(SERVER);
      await handleActCommand({ positional, flags, context: { server: SERVER || "", config }, humanMode, output, outputError });
      return;
    }

    if (positional[0] === "review") {
      await handleReviewCommand({ positional, flags, context: { server: SERVER || "" }, humanMode, output, outputError });
      return;
    }

    if (positional[0] === "execute" && positional.length === 2) {
      if (!requireServer("This command requires SUPERCLI_SERVER and a persisted plan.")) return;
      await handleExecutePlan(positional[1], { SERVER, output, outputError });
      return;
    }

    // Namespace/resource browse (1 or 2 positionals)
    if (positional.length === 1 || positional.length === 2) {
      const config = await loadConfig(SERVER);
      handleNamespaceBrowse(config, positional, { humanMode, output, outputError });
      return;
    }

    // Full ns.res.act execution
    const [namespace, resource, action] = positional;
    const config = await loadConfig(SERVER);
    const cmd = config.commands.find((c) => c.namespace === namespace && c.resource === resource && c.action === action);
    if (!cmd) {
      // Check if namespace exists at all — if not, it's an input error (85), not resource (92)
      const nsExists = (config.commands || []).some(c => c.namespace === namespace);
      if (!nsExists) {
        outputError({ code: 85, type: "invalid_argument", message: `Namespace '${namespace}' not found`,
          suggestions: ["Run: supercli commands", "Run: supercli plugins explore --name " + namespace] });
      } else {
        outputError({ code: 92, type: "resource_not_found", message: `Command ${namespace}.${resource}.${action} not found`,
          suggestions: ["Run: supercli commands", `Run: supercli ${namespace} ${resource}`, `Run: supercli discover --intent "${namespace} ${resource} ${action}" --json`, `Run: supercli plugins explore --name ${resource} --json`] });
      }
      return;
    }

    if (flags.schema) { handleSchema(cmd, positional, { output }); return; }

    const uFlags = userFlags(flags, cmd);
    const remainingPositionalArgs = positional.slice(3);
    const positionalArgNames = Array.isArray(cmd.adapterConfig?.positionalArgs) ? cmd.adapterConfig.positionalArgs : [];
    if (cmd.adapterConfig?.passthrough !== true && remainingPositionalArgs.length > 0) {
      let idx = 0;
      for (const name of positionalArgNames) {
        if (idx >= remainingPositionalArgs.length) break;
        if (uFlags[name] !== undefined) continue;
        uFlags[name] = remainingPositionalArgs[idx++];
      }
      const rest = remainingPositionalArgs.slice(idx);
      if (rest.length > 0) uFlags.__positionalArgs = rest;
    }

    validateCommandArguments(cmd, uFlags);

    if (cmd.adapterConfig && cmd.adapterConfig.passthrough === true) uFlags.__rawArgs = remainingPositionalArgs;

    await handleExecute(cmd, uFlags, config, {
      SERVER, humanMode, output, outputError, outputHumanTable,
      writeLog, getClientId,
      makeStreamEmitter: (name) => makeStreamEmitter(name, { humanMode, output }),
    });
  } catch (err) {
    outputError({ code: err.code || 110, type: err.type || "internal_error", message: err.message, recoverable: !!err.recoverable, suggestions: err.suggestions || [] });
  }
}

main();
