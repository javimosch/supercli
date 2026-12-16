"use strict"

// What a user or agent actually does, with fake programs so nothing is installed or fetched.
jest.setTimeout(30000) // hang guard
const fs = require("fs")
const path = require("path")
const { sandbox } = require("../helpers/stability")

let box, env
beforeAll(() => {
  box = sandbox()
  const tool = box.write("bin/faketool", `#!${process.execPath}\nconst a=process.argv.slice(2)\nif(a[0]==="boom"){console.error("it broke");process.exit(7)}\nconsole.log(JSON.stringify({args:a}))\n`)
  fs.chmodSync(tool, 0o755)
  env = { PATH: `${path.dirname(tool)}:${process.env.PATH}` }
  const cmd = (resource, action, baseArgs, extra = {}, command = "faketool") =>
    ({ namespace: "demo", resource, action, description: `${resource} ${action}`, adapter: "process", adapterConfig: { command, baseArgs, ...extra }, args: [] })
  box.write("demo/plugin.json", { name: "demo", version: "1.0.0", checks: [{ type: "binary", name: "faketool" }], commands: [
    { ...cmd("say", "hi", ["hi"], { positionalArgs: ["who"] }), args: [{ name: "loud", type: "boolean" }] }, { ...cmd("say", "pin", ["pin"]), args: [{ name: "version", type: "string" }] }, cmd("say", "boom", ["boom"]),
    cmd("say", "gone", [], {}, "no-such-program-xyz"), cmd("_", "_", [], { passthrough: true })
  ] })
})
afterAll(() => box.remove())

const sc = (...args) => box.sc([...args, "--json"], { env })

test("install, find, inspect and run a plugin", () => {
  expect(sc("plugins", "install", "./demo/plugin.json").code).toBe(0)
  expect(sc("plugins", "list").stdout).toContain("demo")
  expect(sc("commands", "--query", "demo").stdout).toContain("say")
  expect(sc("inspect", "demo", "say", "hi").code).toBe(0)
  const run = sc("demo", "say", "hi", "--who", "a b; echo x", "--loud")
  expect(run.code).toBe(0)
  expect(run.json.data.args).toEqual(["hi", "a b; echo x", "--loud"])
})

test.each([
  [["_", "_", "sub", "--flag", "v w"], ["sub", "--flag", "v w"]],
  [["_", "_", "version", "--json"], ["version"]],
  [["_", "_", "x", "--", "--json"], ["x", "--json"]],
  [["sub", "--flag", "v w"], ["sub", "--flag", "v w"]],
  [["_", "_", "--version"], ["--version"]],
  [["--version"], ["--version"]],
  [["_", "_", "--server", "x"], ["--server", "x"]]
])("passthrough %j forwards %j", (typed, received) => {
  const run = box.sc(["demo", ...typed], { env })
  expect(run.code).toBe(0)
  expect(run.json.data.args).toEqual(received)
})

test("a command's own --version flag reaches the program", () => {
  const run = sc("demo", "say", "pin", "--version", "2.1")
  expect(run.json.data.args).toEqual(["pin", "--version", "2.1"])
})

test("a failing program and a missing program are reported as errors", () => {
  const boom = sc("demo", "say", "boom")
  expect(boom.code).not.toBe(0)
  expect(boom.error.message).toContain("it broke")
  const gone = sc("demo", "say", "gone")
  expect(gone.code).toBe(85)
  expect(gone.error.message).toContain("no-such-program-xyz")
})

test("removing a plugin removes its commands", () => {
  expect(sc("plugins", "remove", "demo").code).toBe(0)
  expect(sc("demo", "say", "hi").code).not.toBe(0)
})

// Users upgrading may carry entries written by versions that accepted broken manifests
test("a lock file left by an older version doesn't break the CLI", () => {
  box.write(".supercli/plugins/plugins.lock.json", { version: 1, installed: { awl: { name: "awl", version: "1.0.0", commands: [{ name: "lookup", binary: "awl" }] },
    old: { name: "old", commands: [{ namespace: "old", resource: "r", action: "a", adapter: "process", adapterConfig: { command: "faketool" } }] } } })
  for (const args of [["commands"], ["plugins", "list"], ["skills", "list"], ["discover", "--intent", "dns"]]) {
    expect({ args, code: sc(...args).code }).toEqual({ args, code: 0 })
  }
  expect(sc("old", "r", "a").code).toBe(0)
})

test.each([["commands"], ["plugins", "list"]])("a corrupted lock file gives a clean answer to sc %s %s", (...args) => {
  box.write(".supercli/plugins/plugins.lock.json", "{not json")
  const r = sc(...args.filter(Boolean))
  expect(r.stderr).not.toMatch(/^\s+at .+:\d+:\d+/m)
  expect(r.json || r.error).toBeTruthy()
})

test.each([["999.0.0", false], ["0.0.1", true]])("update check against registry version %s: up to date = %s", (version, current) => {
  const url = `data:application/json,${encodeURIComponent(JSON.stringify({ version }))}`
  const r = box.sc(["update", "--check", "--json"], { env: { SUPERCLI_UPDATE_URL: url } })
  expect(r.json.data.up_to_date).toBe(current)
})

test.each(["install", "learn"])("plugins %s of an unknown name says how to fetch plugins", verb => {
  const run = sc("plugins", verb, "no-such-plugin-xyz")
  expect(run.code).toBe(92)
  expect(run.error.suggestions).toEqual(["Run: sc plugins update", "Run: sc plugins explore --name no-such-plugin-xyz"])
})
