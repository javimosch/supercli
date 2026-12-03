"use strict"

// One real server, one real worker. Nothing leaves the machine.
jest.setTimeout(30000) // hang guard
const fs = require("fs")
const path = require("path")
const net = require("net")
const { spawn } = require("child_process")
const { ROOT, sandbox } = require("../helpers/stability")

const KEY = "stability-admin-key-0123456789abcdef"
let hub, worker, child, base, env

const freePort = () => new Promise(done => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => done(port)) }) })
const api = (route, init = {}) => fetch(base + route, { ...init, redirect: "manual",
  headers: { "X-API-Key": KEY, "Content-Type": "application/json", Accept: "application/json", ...init.headers } })
const post = (route, body) => api(route, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body) })

beforeAll(async () => {
  hub = sandbox(); worker = sandbox()
  const port = await freePort()
  base = `http://127.0.0.1:${port}`
  child = spawn(process.execPath, [path.join(ROOT, "server", "app.js")], { cwd: hub.home, stdio: "ignore",
    env: { PATH: process.env.PATH, HOME: hub.home, PORT: String(port), SUPERCLI_ADMIN_KEY: KEY, SUPERCLI_STORAGE_DIR: path.join(hub.home, "s") } })
  for (let i = 0; i < 80; i++) {
    try { if ((await fetch(`${base}/llms.txt`)).ok) break } catch { await new Promise(r => setTimeout(r, 50)) }
  }
  const tool = worker.write("bin/faketool", `#!${process.execPath}\nconsole.log(JSON.stringify({args:process.argv.slice(2)}))\n`)
  fs.chmodSync(tool, 0o755)
  env = { PATH: `${path.dirname(tool)}:${process.env.PATH}`, SUPERCLI_SERVER: base, SUPERCLI_API_KEY: KEY }
}, 30000)

afterAll(async () => {
  await new Promise(done => { child.once("close", done); child.kill() })
  hub.remove(); worker.remove()
})

test("every dashboard page renders", async () => {
  const pages = ["/", "/api/commands", "/api/commands/new", "/api/adapters", "/api/adapters/new", "/api/specs", "/api/mcp",
    "/api/jobs", "/api/plugins", "/api/plugins/clients", "/api/clients", "/api/settings", "/api/api-keys", "/api/plans"]
  const broken = []
  for (const page of pages) {
    const res = await api(page, { headers: { Accept: "text/html" } })
    if (res.status >= 400) broken.push(`${page} ${res.status}`)
  }
  expect(broken).toEqual([])
})

test("the clients page can load its data", async () => {
  const res = await api("/api/plugins/clients?format=json")
  expect(res.status).toBe(200)
})

test("bad input is rejected, not a server error", async () => {
  const cases = [["/api/commands", {}], ["/api/commands", "{not json"], ["/api/adapters", {}], ["/api/mcp", {}], ["/api/specs", {}], ["/api/jobs", {}], ["/api/api-keys", {}]]
  const wrong = []
  for (const [route, body] of cases) {
    const res = await post(route, body)
    if (res.status < 400 || res.status >= 500) wrong.push(`${route} ${JSON.stringify(body).slice(0, 12)} -> ${res.status}`)
  }
  expect(wrong).toEqual([])
})

test("a command created on the server syncs to a worker and runs there", async () => {
  const created = await post("/api/commands", { namespace: "hub", resource: "say", action: "hi", adapter: "process", adapterConfig: { command: "faketool", baseArgs: ["from-hub"] } })
  expect(created.status).toBeLessThan(300)
  expect(worker.sc(["sync", "--json"], { env }).code).toBe(0)
  const run = worker.sc(["hub", "say", "hi", "--json"], { env })
  expect(run.json.data.args).toEqual(["from-hub"])
})
