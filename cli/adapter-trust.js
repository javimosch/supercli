"use strict"

/**
 * Local approval for custom JavaScript adapters.
 *
 * An adapter file can arrive with a cloned project or a server sync, so it runs
 * only after someone approves that exact content at that exact path. The record
 * lives in the home folder, where neither of those can write it.
 */

const fs = require("fs")
const path = require("path")
const crypto = require("crypto")
const { getSupercliHome } = require("./supercli-home")

const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/

const storeFile = () => path.join(getSupercliHome(), "trusted-adapters.json")
const digest = (source) => crypto.createHash("sha256").update(source).digest("hex")

function fail(code, type, message, suggestions = []) {
  return Object.assign(new Error(message), { code, type, recoverable: false, suggestions })
}

function adapterDirs() {
  return [path.join(process.cwd(), ".supercli", "adapters"), path.join(getSupercliHome(), "adapters")]
}

/** The file that would run for this name: the project folder wins over home. */
function findAdapter(name) {
  if (!SAFE_NAME.test(String(name))) return null
  return adapterDirs().map(dir => path.join(dir, `${name}.js`)).find(file => fs.existsSync(file)) || null
}

function readStore() {
  try {
    return JSON.parse(fs.readFileSync(storeFile(), "utf-8")).files || {}
  } catch {
    return {} // missing or unreadable: nothing is trusted
  }
}

function writeStore(files) {
  fs.mkdirSync(path.dirname(storeFile()), { recursive: true })
  const tmp = `${storeFile()}.${process.pid}.tmp`
  fs.writeFileSync(tmp, JSON.stringify({ version: 1, files }, null, 2) + "\n", { mode: 0o600 })
  fs.renameSync(tmp, storeFile())
}

/** "trusted", "changed" (approved before, content differs) or "untrusted". */
function trustState(file, source) {
  const recorded = readStore()[fs.realpathSync(file)]
  if (!recorded) return "untrusted"
  return recorded === digest(source) ? "trusted" : "changed"
}

/** Throw unless this source may run. Callers must run exactly the source passed here. */
function assertTrusted(name, file, source) {
  if (process.env.SUPERCLI_TRUST_ADAPTERS === "all") return
  const state = trustState(file, source)
  if (state === "trusted") return
  const why = state === "changed" ? "has changed since it was approved" : "has not been approved"
  throw fail(91, "safety_violation", `Custom adapter '${name}' ${why}: ${file}`, [
    `A person should review the file, then run: sc adapters trust ${name}`
  ])
}

function requireAdapter(name) {
  const file = findAdapter(name)
  if (!file) throw fail(92, "resource_not_found", `No local adapter named '${name}'`)
  return file
}

function trust(name) {
  const file = requireAdapter(name)
  const source = fs.readFileSync(file, "utf-8")
  const files = readStore()
  files[fs.realpathSync(file)] = digest(source)
  writeStore(files)
  return { name, file, sha256: digest(source), state: "trusted" }
}

function revoke(name) {
  const file = requireAdapter(name)
  const files = readStore()
  const real = fs.realpathSync(file)
  const removed = real in files
  delete files[real]
  writeStore(files)
  return { name, file, revoked: removed }
}

function list() {
  const seen = new Map()
  for (const dir of adapterDirs()) {
    let entries = []
    try { entries = fs.readdirSync(dir) } catch { /* no folder */ }
    for (const entry of entries.filter(e => e.endsWith(".js"))) {
      const name = entry.slice(0, -3)
      if (seen.has(name) || !SAFE_NAME.test(name)) continue
      const file = path.join(dir, entry)
      seen.set(name, { name, file, state: trustState(file, fs.readFileSync(file, "utf-8")) })
    }
  }
  return [...seen.values()]
}

async function handleAdaptersCommand({ positional, humanMode, output, outputError }) {
  const [, action = "list", name] = positional
  try {
    if (action === "list") {
      const adapters = list()
      if (!humanMode) return output({ adapters })
      for (const a of adapters) console.log(`${a.state.padEnd(9)} ${a.name}  ${a.file}`)
      if (adapters.length === 0) console.log("No local custom adapters.")
      return
    }
    if ((action === "trust" || action === "revoke") && name) {
      const result = action === "trust" ? trust(name) : revoke(name)
      if (!humanMode) return output({ ok: true, ...result })
      console.log(action === "trust" ? `Trusted ${result.file}\nsha256 ${result.sha256}` : `Revoked ${result.file}`)
      return
    }
    throw fail(85, "invalid_argument", "Usage: sc adapters [list] | trust <name> | revoke <name>")
  } catch (err) {
    outputError({ code: err.code || 110, type: err.type || "internal_error", message: err.message, recoverable: false, suggestions: err.suggestions || [] })
  }
}

module.exports = { findAdapter, assertTrusted, trust, revoke, list, handleAdaptersCommand }
