"use strict"

// The contract agents rely on, checked against the real CLI with stdin closed.
jest.setTimeout(30000) // hang guard
const { sandbox } = require("../helpers/stability")

let box
beforeAll(() => { box = sandbox() })
afterAll(() => box.remove())

const OK = ["", "help", "help-json", "guide", "version", "config show", "commands", "plugins list",
  "plugins explore --name git", "skills list", "skills search --query git", "discover --intent files",
  "mcp list", "adapters list", "telemetry"]

test.each(OK)("sc %s succeeds with JSON on stdout", (line) => {
  const r = box.sc([...line.split(" ").filter(Boolean), "--json"])
  expect({ code: r.code, json: r.json !== null, stderr: r.json ? "" : r.stderr.slice(0, 200) }).toEqual({ code: 0, json: true, stderr: "" })
})

const FAILS = [
  ["inspect", 85], ["inspect a b c", 92], ["plugins show nope", 92], ["plugins install nope", 92],
  ["plugins doctor nope", 92], ["plugins learn nope", 92], ["plugins bogus", 85], ["skills get nope", 85],
  ["skills bogus", 85], ["mcp bogus", 85], ["config bogus", 85], ["adapters trust", 85],
  ["adapters trust nope", 92], ["server status", 85], ["sync", 85], ["plan", 85], ["act", 85], ["review", 85],
  ["run", 85], ["nope", 85], ["nope nope nope", 85]
]

test.each(FAILS)("sc %s fails with exit %i and a structured error", (line, code) => {
  const r = box.sc([...line.split(" "), "--json"])
  expect(r.code).toBe(code)
  const error = r.error || r.json?.error
  expect(error).toMatchObject({ message: expect.any(String), type: expect.any(String) })
  expect(r.stderr).not.toMatch(/^\s+at .+:\d+:\d+/m) // no stack traces
})
