"use strict"

// 20,000+ commands share a few dozen configuration shapes. Run one real command of
// each shape against a fake program and check its arguments arrive as declared.
jest.setTimeout(30000) // hang guard
const fs = require("fs")
const path = require("path")
const { execute } = require("../../cli/adapters/process")
const { buildScript } = require("../../cli/shell-template")
const { bundledManifests, sandbox, summarize } = require("../helpers/stability")

const commands = bundledManifests().flatMap(({ name, manifest }) =>
  (Array.isArray(manifest?.commands) ? manifest.commands : []).map(cmd => ({ plugin: name, cmd })))

function shapeOf({ cmd }) {
  const config = cmd.adapterConfig || {}
  const keys = Object.keys(config).filter(k => !["command", "baseArgs", "missingDependencyHelp", "timeout_ms"].includes(k))
    .map(k => (typeof config[k] === "boolean" || k === "cwd" ? `${k}=${config[k]}` : k)).sort()
  return `${keys.join(",")}|base=${Math.min((config.baseArgs || []).length, 2)}|positional=${Math.min((config.positionalArgs || []).length, 2)}`
}

test("one command of every process shape delivers its arguments", async () => {
  const shapes = new Map()
  for (const entry of commands) if (entry.cmd.adapter === "process" && !shapes.has(shapeOf(entry))) shapes.set(shapeOf(entry), entry)
  const box = sandbox()
  const tool = box.write("faketool", "#!/bin/sh\nfor a in \"$@\"; do printf '%s\\037' \"$a\"; done\n")
  fs.chmodSync(tool, 0o755)
  const failures = []
  for (const [shape, { plugin, cmd }] of shapes) {
    const config = cmd.adapterConfig
    // Detached, interactive and streaming commands have their own tests
    if (config.detached || config.requiresInteractive || config.stream) continue
    const positional = config.passthrough ? [] : (config.positionalArgs || [])
    const flags = Object.fromEntries(positional.map((n, i) => [n, `p${i} x;y`]))
    if (config.passthrough) flags.__rawArgs = ["raw one", "--two"]
    if (config.stdinArg) flags[config.stdinArg] = "secret"
    try {
      const result = await execute({ ...cmd, plugin_dir: path.dirname(tool), adapterConfig: { ...config, command: tool, parseJson: false, timeout_ms: 2000, cwd: undefined, env: undefined } }, flags)
      const got = String(result.raw || "").split("\x1f").slice(0, -1)
      const wanted = [...(config.baseArgs || []), ...(config.passthrough ? flags.__rawArgs : positional.map(n => flags[n]))]
      const missing = wanted.filter(w => !got.includes(String(w).trim()) && !got.includes(String(w)))
      if (missing.length) failures.push({ cause: `arguments missing (${shape})`, where: `${plugin} ${cmd.resource} ${cmd.action}` })
    } catch (err) {
      failures.push({ cause: `${err.message.slice(0, 90)} (${shape})`, where: `${plugin} ${cmd.resource} ${cmd.action}` })
    }
  }
  box.remove()
  expect(summarize(failures)).toEqual([])
}, 30000)

test("every bundled shell command builds a script from hostile values", () => {
  const failures = []
  for (const { plugin, cmd } of commands.filter(c => c.cmd.adapter === "shell")) {
    const script = cmd.adapterConfig.script
    const flags = Object.fromEntries([...script.matchAll(/\{\{#?([A-Za-z0-9_-]+)\}\}/g)].map(m => [m[1], "$(false)"]))
    try {
      const built = buildScript(script, flags)
      if (built.script.includes("$(false)") || /\{\{[#/]/.test(built.script)) throw new Error("placeholder or value left in script")
    } catch (err) {
      failures.push({ cause: err.message.slice(0, 90), where: `${plugin} ${cmd.action}` })
    }
  }
  expect(summarize(failures)).toEqual([])
})
