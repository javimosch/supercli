"use strict"

// Starts the real server: the bug was in how the whole app was wired together.
const fs = require("fs")
const os = require("os")
const path = require("path")
const net = require("net")
const { spawn } = require("child_process")

const ADMIN = "test-admin-key-0123456789abcdef"
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, () => { const { port } = s.address(); s.close(() => r(port)) }) })

async function startServer(extraEnv = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sc-auth-"))
  const port = await freePort()
  const child = spawn(process.execPath, [path.join(__dirname, "..", "server", "app.js")], {
    cwd: dir,
    env: { PATH: process.env.PATH, HOME: dir, PORT: String(port), SUPERCLI_STORAGE_DIR: path.join(dir, "storage"), ...extraEnv }
  })
  let log = ""
  child.stdout.on("data", d => { log += d })
  child.stderr.on("data", d => { log += d })
  const base = `http://127.0.0.1:${port}`
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${base}/llms.txt`)).ok) break } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100))
  }
  return {
    base, dir, port, log: () => log,
    stop: async () => {
      await new Promise(r => { child.once("close", r); child.kill() })
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
}

describe("server authentication", () => {
  let server
  const call = (route, init = {}) => fetch(server.base + route, { redirect: "manual", ...init })
  const json = (method, body, headers = {}) => ({ method, body: JSON.stringify(body), headers: { "Content-Type": "application/json", ...headers } })
  const admin = { "X-API-Key": ADMIN }

  beforeAll(async () => { server = await startServer({ SUPERCLI_ADMIN_KEY: ADMIN }) }, 20000)
  afterAll(async () => { await server.stop() })

  const PROTECTED = [
    ["GET", "/"], ["GET", "/api/adapters"], ["GET", "/api/adapters?format=json"], ["POST", "/api/adapters"],
    ["POST", "/api/adapters/execute"], ["GET", "/api/settings"], ["PUT", "/api/settings"], ["GET", "/api/api-keys"],
    ["POST", "/api/api-keys"], ["DELETE", "/api/api-keys/x"], ["GET", "/api/config"], ["GET", "/api/plugins"],
    ["GET", "/api/commands"], ["GET", "/api/specs"], ["GET", "/api/mcp"], ["GET", "/api/plans"], ["POST", "/api/jobs"],
    ["POST", "/api/clients/heartbeat"], ["GET", "/api/dashboard"], ["GET", "/uploads/x.json"], ["GET", "/docs/x"],
    ["GET", "/API/ADAPTERS"], ["GET", "//api/adapters"], ["POST", "/api"], ["GET", "/static/../api/api-keys"]
  ]

  test.each(PROTECTED)("%s %s needs a key, whatever Accept says", async (method, route) => {
    for (const accept of ["*/*", "application/json", "text/html"]) {
      const res = await call(route, { method, headers: { Accept: accept, "Content-Type": "application/json" } })
      const redirected = res.status === 302 && res.headers.get("location") === "/login"
      expect([401, 404].includes(res.status) || redirected).toBe(true)
      expect(await res.text()).not.toContain(ADMIN)
    }
  })

  test("only the discovery pages and sign-in are public", async () => {
    for (const route of ["/llms.txt", "/api", "/login"]) expect((await call(route)).status).toBe(200)
    expect((await (await call("/api")).json()).auth.required).toBe(true)
  })

  test("a wrong key is refused and the admin key works", async () => {
    expect((await call("/api/api-keys?format=json", { headers: { "X-API-Key": "nope" } })).status).toBe(401)
    expect((await call("/api/api-keys?format=json", { headers: admin })).status).toBe(200)
  })

  test("stored settings cannot open the server", async () => {
    expect((await call("/api/settings", json("PUT", { public_access: true, admin_mode_enabled: true }, admin))).status).toBe(200)
    expect((await call("/api/adapters?format=json")).status).toBe(401)
  })

  test("a minted key works until it is revoked, sessions included", async () => {
    const { key } = await (await call("/api/api-keys", json("POST", { name: "worker" }, admin))).json()
    const login = await call("/login", { method: "POST", body: new URLSearchParams({ key }) })
    const cookie = login.headers.get("set-cookie").split(";")[0]
    expect((await call("/api/config", { headers: { "X-API-Key": key } })).status).toBe(200)
    expect((await call("/api/config", { headers: { cookie } })).status).toBe(200)
    await call(`/api/api-keys/${key}`, { method: "DELETE", headers: admin })
    expect((await call("/api/config", { headers: { "X-API-Key": key } })).status).toBe(401)
    expect((await call("/api/config", { headers: { cookie } })).status).toBe(401)
  })

  test("the session cookie is protected and changes need our own origin", async () => {
    expect((await call("/login", { method: "POST", body: new URLSearchParams({ key: "bad" }) })).status).toBe(401)
    const login = await call("/login", { method: "POST", body: new URLSearchParams({ key: ADMIN }) })
    const header = login.headers.get("set-cookie")
    expect(header).toMatch(/HttpOnly; SameSite=Strict/)
    const cookie = header.split(";")[0]
    const mint = origin => call("/api/api-keys", json("POST", { name: "x" }, origin ? { cookie, origin } : { cookie }))
    expect((await mint()).status).toBe(403)
    expect((await mint("http://evil.example")).status).toBe(403)
    expect((await mint("http://127.0.0.1:1")).status).toBe(403)
    expect((await mint(server.base)).status).toBe(201)
    await call("/logout", { method: "POST", headers: { cookie, origin: server.base } })
    expect((await call("/api/config", { headers: { cookie } })).status).toBe(401)
  })

  test("requests are denied when the check itself fails", async () => {
    const express = require("express")
    expect(express).toBeDefined()
    jest.resetModules()
    jest.doMock("../server/services/pluginsService", () => ({ getSettings: async () => { throw new Error("storage down") } }))
    const { requireAuth } = require("../server/middleware/auth")
    const res = { status: jest.fn().mockReturnThis(), json: jest.fn() }
    const next = jest.fn()
    jest.spyOn(console, "error").mockImplementation(() => {})
    await requireAuth({ method: "GET", path: "/api/config", query: {}, headers: { "x-api-key": "k" } }, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(503)
    jest.dontMock("../server/services/pluginsService")
  })

  test("without SUPERCLI_ADMIN_KEY a private key file is created and not printed", async () => {
    const other = await startServer()
    const file = path.join(other.dir, "storage", "admin-key")
    const key = fs.readFileSync(file, "utf-8").trim()
    expect(fs.statSync(file).mode & 0o077).toBe(0)
    expect(other.log()).toContain("admin-key")
    expect(other.log()).not.toContain(key)
    expect((await fetch(`${other.base}/api/config`, { headers: { "X-API-Key": key } })).status).toBe(200)
    await other.stop()
  }, 20000)

  test("SUPERCLI_SERVER_OPEN=1 is the explicit opt-out", async () => {
    const other = await startServer({ SUPERCLI_SERVER_OPEN: "1" })
    expect((await fetch(`${other.base}/api/config`)).status).toBe(200)
    expect(other.log()).toContain("auth      : OFF")
    await other.stop()
  }, 20000)
})
