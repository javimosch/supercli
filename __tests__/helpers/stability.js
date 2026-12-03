"use strict"

// Shared by the stability suite. Keep it cheap: offline, one worker, short reports.
const fs = require("fs")
const path = require("path")

const ROOT = path.join(__dirname, "..", "..")

function bundledManifests() {
  const dir = path.join(ROOT, "plugins")
  const found = []
  for (const name of fs.readdirSync(dir)) {
    const file = path.join(dir, name, "plugin.json")
    if (!fs.existsSync(file)) continue
    try {
      found.push({ name, manifest: JSON.parse(fs.readFileSync(file, "utf-8")) })
    } catch (error) {
      found.push({ name, manifest: null, error: error.message })
    }
  }
  return found
}

/** Group failures by cause and show a few examples, so a red run stays short. */
function summarize(failures) {
  const groups = new Map()
  for (const { cause, where } of failures) {
    if (!groups.has(cause)) groups.set(cause, [])
    groups.get(cause).push(where)
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, 10)
    .map(([cause, where]) => `${where.length}x ${cause} e.g. ${where.slice(0, 3).join(", ")}`)
}

module.exports = { ROOT, bundledManifests, summarize }

const os = require("os")
const { spawnSync } = require("child_process")

/** A throwaway HOME plus a way to run the real CLI in it, as a user or agent would. */
function sandbox() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), "sc-stab-"))
  const env = { HOME: home, PATH: process.env.PATH, SUPERCLI_NO_NUDGE: "1", DO_NOT_TRACK: "1" }
  return {
    home,
    sc(args, options = {}) {
      const r = spawnSync(process.execPath, [path.join(ROOT, "cli", "supercli.js"), ...args],
        { cwd: home, env: { ...env, ...options.env }, input: options.input, encoding: "utf-8", timeout: 20000 }) // catches hangs; normal calls take well under 1s
      const parse = text => { try { return JSON.parse(text) } catch { return null } }
      return { code: r.status, stdout: r.stdout, stderr: r.stderr, json: parse(r.stdout), error: parse(r.stderr)?.error }
    },
    write(relative, content) {
      const file = path.join(home, relative)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, typeof content === "string" ? content : JSON.stringify(content))
      return file
    },
    remove: () => fs.rmSync(home, { recursive: true, force: true })
  }
}

module.exports.sandbox = sandbox
