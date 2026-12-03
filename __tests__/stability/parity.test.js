"use strict"

// The same plugin and the same words must reach the program the same way in all three CLIs.
// Runs when SC_ZIG / SC_MACHIN point at built binaries (CI builds both).
jest.setTimeout(30000) // hang guard
const fs = require("fs")
const path = require("path")
const { spawnSync } = require("child_process")
const { sandbox } = require("../helpers/stability")

const others = [["sc-zig", process.env.SC_ZIG], ["sc-machin", process.env.SC_MACHIN]].filter(([, bin]) => bin)
// describe.each rejects an empty table, even inside a skipped block
const suite = others.length ? describe : describe.skip
const clis = others.length ? others : [["no native CLI configured", null]]

suite("parity with the Node CLI", () => {
  let box, env
  beforeAll(() => {
    box = sandbox()
    const tool = box.write("bin/faketool", `#!${process.execPath}\nconsole.log(JSON.stringify({args:process.argv.slice(2)}))\n`)
    fs.chmodSync(tool, 0o755)
    env = { PATH: `${path.dirname(tool)}:${process.env.PATH}` }
    const cmd = (resource, action, extra, command = "faketool") =>
      ({ namespace: "demo", resource, action, description: "d", adapter: "process", adapterConfig: { command, ...extra }, args: [] })
    box.write("demo/plugin.json", { name: "demo", commands: [
      cmd("say", "hi", { baseArgs: ["hi"], positionalArgs: ["who"] }), cmd("say", "gone", {}, "no-such-program-xyz"),
      cmd("_", "_", { passthrough: true })] })
    expect(box.sc(["plugins", "install", "./demo/plugin.json", "--json"], { env }).code).toBe(0)
  })
  afterAll(() => box.remove())

  const run = (bin, args) => {
    const r = spawnSync(bin, args, { cwd: box.home, encoding: "utf-8", timeout: 20000,
      env: { HOME: box.home, ...env, SUPERCLI_TELEMETRY: "0", DO_NOT_TRACK: "1", SUPERCLI_NO_NUDGE: "1" } })
    const parse = text => { try { return JSON.parse(text) } catch { return null } }
    return { code: r.status, out: parse(r.stdout), err: parse(r.stderr) || parse(r.stdout) }
  }
  const received = out => out?.data?.args || out?.args

  describe.each(clis)("%s", (_, bin) => {
    test.each([
      [["demo", "say", "hi", "--who", "bob", "--json"], ["hi", "bob"]],
      [["demo", "say", "hi", "--who", "a b; echo x", "--json"], ["hi", "a b; echo x"]],
      [["demo", "_", "_", "sub", "--flag", "v w", "--json"], ["sub", "--flag", "v w"]],
      [["demo", "_", "_", "version", "--json"], ["version"]]
    ])("%j reaches the program as %j", (typed, expected) => {
      expect(received(run(bin, typed).out)).toEqual(expected)
    })

    test("a missing program is a structured error", () => {
      const r = run(bin, ["demo", "say", "gone", "--json"])
      expect(r.code).not.toBe(0)
      expect(JSON.stringify(r.err)).toContain("no-such-program-xyz")
    })

    test("reports one version everywhere", () => {
      const versions = new Set()
      for (const args of [["version", "--json"], ["--json"], ["help", "--json"], ["guide", "--json"], ["telemetry", "--json"]]) {
        for (const m of run(bin, args).out ? JSON.stringify(run(bin, args).out).matchAll(/"(?:version|tool_version)":"v?(\d+\.\d+\.\d+)"/g) : []) versions.add(m[1])
      }
      expect([...versions]).toHaveLength(1)
    })

    test("unknown commands and typos fail", () => {
      for (const args of [["nope", "nope", "nope"], ["inspect", "a", "b", "c"], ["plugins", "bogus"]]) {
        expect({ args, failed: run(bin, [...args, "--json"]).code !== 0 }).toEqual({ args, failed: true })
      }
    })
  })
})
