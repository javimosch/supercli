"use strict"

jest.setTimeout(30000) // hang guard
const { sandbox } = require("../helpers/stability")

let box
beforeAll(() => { box = sandbox() })
afterAll(() => box.remove())

const good = { namespace: "demo", resource: "say", action: "hi", adapter: "process", adapterConfig: { command: "echo" }, args: [] }

test.each([
  ["no namespace, resource or action", { name: "lookup", binary: "x" }],
  ["no adapter", { namespace: "demo", resource: "r", action: "a" }],
  ["an invalid built-in adapter config", { ...good, adapterConfig: {} }]
])("install refuses a command with %s and records nothing", (_, command) => {
  box.write("bad/plugin.json", { name: "bad", commands: [good, command] })
  const result = box.sc(["plugins", "install", "./bad/plugin.json", "--json"])
  expect(result.code).toBe(85)
  expect(result.error.message).toMatch(/command #2/)
  expect(box.sc(["plugins", "list", "--json"]).stdout).not.toContain("\"bad\"")
})

test("install accepts workflow and custom adapter commands", () => {
  box.write("ok/plugin.json", { name: "ok", commands: [good,
    { namespace: "demo", resource: "flow", action: "run", type: "workflow", steps: ["demo.say.hi"] },
    { namespace: "demo", resource: "mine", action: "run", adapter: "my-adapter" }] })
  expect(box.sc(["plugins", "install", "./ok/plugin.json", "--json"]).code).toBe(0)
})
