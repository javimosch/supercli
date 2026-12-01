"use strict"

// Real processes: the point is what is still running afterwards.
const fs = require("fs")
const os = require("os")
const path = require("path")
const { execute } = require("../cli/adapters/process")

const node = (code, config = {}, flags = {}) =>
  execute({ adapterConfig: { command: process.execPath, baseArgs: ["-e", code], ...config } }, flags)

const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }

describe("process adapter limits and input", () => {
  let dir
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "proc-ctl-")) })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  test("stdinArg goes to stdin and stays out of the arguments", async () => {
    const code = "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>console.log(JSON.stringify({stdin:s,argv:process.argv.slice(1)})))"
    await expect(node(code, { stdinArg: "token" }, { token: "s3cret" })).resolves.toEqual({ stdin: "s3cret", argv: [] })
  })

  test("objects are sent to stdin as JSON", async () => {
    const code = "process.stdin.pipe(process.stdout)"
    await expect(node(code, { stdinArg: "data" }, { data: { a: [1] } })).resolves.toEqual({ a: [1] })
  })

  test("a child that ignores large stdin does not crash the caller", async () => {
    await expect(node("process.exit(0)", { stdinArg: "data" }, { data: "x".repeat(5_000_000) })).resolves.toEqual({})
  })

  test("without a value for stdinArg, stdin is closed", async () => {
    const code = "process.stdin.on('data',()=>{}).on('end',()=>console.log('1'))"
    await expect(node(code, { stdinArg: "data" })).resolves.toBe(1)
  })

  test("too much output fails instead of being cut off", async () => {
    const code = "setInterval(()=>process.stdout.write('x'.repeat(65536)),1)"
    await expect(node(code, { maxOutputBytes: 200000 })).rejects.toThrow("output exceeded 200000 bytes")
  })

  test("a timeout kills grandchildren, even ones that ignore SIGTERM", async () => {
    const pidFile = path.join(dir, "pids")
    const stubborn = "process.on('SIGTERM',()=>{});setInterval(()=>{},1000)"
    const code = `process.on('SIGTERM',()=>{});const c=require('child_process').spawn(process.execPath,['-e',${JSON.stringify(stubborn)}],{stdio:'ignore'});
      require('fs').writeFileSync(${JSON.stringify(pidFile)},process.pid+' '+c.pid);setInterval(()=>{},1000)`
    await expect(node(code, { timeout_ms: 1500 })).rejects.toThrow("timed out after 1500ms")
    const pids = fs.readFileSync(pidFile, "utf-8").split(" ").map(Number)
    await new Promise(r => setTimeout(r, 300))
    expect(pids.filter(alive)).toEqual([])
  }, 15000)
})
