"use strict"

jest.setTimeout(30000) // hang guard
const path = require("path")
const fs = require("fs")
const { validateAdapterConfig, SUPPORTED_ADAPTERS } = require("../../cli/adapter-schema")
const { loadPluginManifest } = require("../../cli/plugins-manifest")
const known = require("../helpers/known-duplicates.json")
const { ROOT, bundledManifests, summarize } = require("../helpers/stability")

const manifests = bundledManifests()

test("every bundled command can pass the validator used at execution", () => {
  const failures = []
  for (const { name, manifest, error } of manifests) {
    if (!manifest) { failures.push({ cause: `unreadable plugin.json: ${error}`, where: name }); continue }
    for (const cmd of Array.isArray(manifest.commands) ? manifest.commands : []) {
      try {
        if (!cmd.namespace || !cmd.resource || !cmd.action) throw new Error("missing namespace, resource or action")
        if (!SUPPORTED_ADAPTERS.includes(cmd.adapter)) throw new Error(`unsupported adapter: ${cmd.adapter}`)
        validateAdapterConfig(cmd)
      } catch (err) {
        failures.push({ cause: err.message, where: name })
      }
    }
  }
  expect(summarize(failures)).toEqual([])
})

test("every bundled plugin loads through the same loader install uses", () => {
  const failures = []
  for (const { name } of manifests) {
    try {
      loadPluginManifest(path.join(ROOT, "plugins", name, "plugin.json"))
    } catch (err) {
      failures.push({ cause: err.message.replace(/ at \S+:/, ":"), where: name })
    }
  }
  expect(summarize(failures)).toEqual([])
})

test("no new command names claimed by two plugins", () => {
  const owners = new Map()
  for (const { name, manifest } of manifests) {
    for (const cmd of Array.isArray(manifest?.commands) ? manifest.commands : []) {
      const id = `${cmd.namespace} ${cmd.resource} ${cmd.action}`
      if (!owners.has(id)) owners.set(id, new Set())
      owners.get(id).add(name)
    }
  }
  const duplicates = [...owners].filter(([, set]) => set.size > 1).map(([id, set]) => `${id} = ${[...set].sort().join("+")}`).sort()
  // Update known-duplicates.json only when an overlap is intentional
  expect(duplicates.filter(d => !known.includes(d))).toEqual([])
})

test("no message tells users to run the old dcli command", () => {
  const cli = fs.readdirSync(path.join(ROOT, "cli"), { recursive: true }).filter(f => f.endsWith(".js")).map(f => path.join("cli", f))
  const plugins = manifests.map(({ name }) => path.join("plugins", name, "plugin.json"))
  const stale = [...cli, ...plugins].filter(file => /\bdcli[ /]/.test(fs.readFileSync(path.join(ROOT, file), "utf-8")))
  expect(stale).toEqual([])
})
