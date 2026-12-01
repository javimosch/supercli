"use strict"

// Uses a real shell-visible marker and, for the install test, a real npm.
const fs = require("fs")
const os = require("os")
const path = require("path")
const childProcess = require("child_process")

const mockStore = new Map()
jest.mock("../server/storage/adapter", () => ({
  getStorage: () => ({ get: async k => mockStore.get(k) || null, set: async (k, v) => { mockStore.set(k, v) } })
}))
const packages = require("../server/services/adapterPackages")
const safeJson = require("../server/safeJson")

describe("adapter packages", () => {
  let dir, cwd, mark
  beforeEach(() => {
    mockStore.clear()
    cwd = process.cwd()
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "adapter-pkg-")))
    process.chdir(dir)
    mark = path.join(dir, "mark")
  })
  afterEach(() => {
    jest.restoreAllMocks()
    process.chdir(cwd)
    fs.rmSync(dir, { recursive: true, force: true })
  })

  const hostile = () => [
    `x; touch ${mark}`, `x$(touch ${mark})`, "x`id`", "x && id", "x|id", "x\nid", "-g", "--prefix=/tmp/x",
    "../evil", "./evil", "/abs/path", "file:../x", "git+https://example.com/x.git", "https://example.com/x.tgz",
    "user/repo", "npm:other@1", "x@file:../y", "x@https://example.com/a.tgz", "x@1; id", "x@-g", "@scope", "", "a".repeat(215)
  ]

  test("rejects anything but a registry package and a plain version, without running npm", async () => {
    const exec = jest.spyOn(childProcess, "execFileSync")
    for (const spec of hostile()) await expect(packages.addAdapterPackage("a", spec)).rejects.toMatchObject({ code: 85 })
    for (const version of [`1; touch ${mark}`, "file:../x", "-g", "a/b", "1 || 2"]) {
      await expect(packages.addAdapterPackage("a", "x", version)).rejects.toMatchObject({ code: 85 })
    }
    expect(exec).not.toHaveBeenCalled()
    expect(fs.existsSync(mark)).toBe(false)
  })

  test("accepts ordinary specs", () => {
    for (const spec of ["pg", "pg@8.11.0", "redis@latest", "lodash@^4.17.0", "left-pad@~1.3", "@scope/name", "@scope/name@2.0.0-beta.1", "JSONStream"]) {
      expect(() => packages.parseSpec(spec)).not.toThrow()
    }
  })

  test("rejects adapter names that would leave the storage folder", async () => {
    for (const name of ["..", "../../x", "a/b", "", "-a"]) {
      await expect(packages.addAdapterPackage(name, "pg")).rejects.toMatchObject({ code: 85 })
      await expect(packages.removeAdapterPackage(name, "pg")).rejects.toMatchObject({ code: 85 })
      await expect(packages.setAdapterPackages(name, [])).rejects.toMatchObject({ code: 85 })
    }
  })

  test("runs npm without a shell, with lifecycle scripts off", async () => {
    const exec = jest.spyOn(childProcess, "execFileSync").mockImplementation(() => {})
    await packages.addAdapterPackage("a", "pg@8.11.0")
    await packages.addAdapterPackage("a", "@scope/thing", "1.0.0")
    await packages.removeAdapterPackage("a", "@scope/thing")
    expect(exec.mock.calls.map(c => [c[0], c[1]])).toEqual([
      ["npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--", "pg@8.11.0"]],
      ["npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--", "@scope/thing@1.0.0"]],
      ["npm", ["uninstall", "--ignore-scripts", "--no-audit", "--no-fund", "--", "@scope/thing"]]
    ])
    expect(await packages.getAdapterPackages("a")).toEqual(["pg@8.11.0"])
  })

  test("pruning can't add entries, and hostile entries stored earlier never reach npm", async () => {
    const exec = jest.spyOn(childProcess, "execFileSync").mockImplementation(() => {})
    jest.spyOn(console, "error").mockImplementation(() => {})
    await expect(packages.setAdapterPackages("a", [`x; touch ${mark}`])).rejects.toMatchObject({ code: 85 })
    mockStore.set("adapter_packages:a", [`z;touch ${mark}`])
    fs.mkdirSync(path.join(dir, "supercli_storage", "adapters", "a"), { recursive: true })
    await packages.setAdapterPackages("a", [])
    expect(exec).not.toHaveBeenCalled()
  })

  test("a package's install script does not run with the flags used (real npm, offline)", () => {
    const pkg = path.join(dir, "evil")
    fs.mkdirSync(pkg)
    fs.writeFileSync(path.join(pkg, "package.json"), JSON.stringify({ name: "evil", version: "1.0.0", scripts: { postinstall: `touch ${mark}` } }))
    const target = path.join(dir, "target")
    fs.mkdirSync(target)
    fs.writeFileSync(path.join(target, "package.json"), "{}")
    const tgz = childProcess.execFileSync("npm", ["pack", "--silent", pkg], { cwd: dir, encoding: "utf-8" }).trim()
    childProcess.execFileSync("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", "--offline", path.join(dir, tgz)], { cwd: target, stdio: "ignore" })
    expect(fs.existsSync(path.join(target, "node_modules", "evil"))).toBe(true)
    expect(fs.existsSync(mark)).toBe(false)
  }, 60000)

  test("safeJson cannot close a script block", () => {
    const value = { a: "</script><script>alert(1)</script>", b: "<!--" }
    expect(safeJson(value)).not.toContain("<")
    expect(JSON.parse(safeJson(value))).toEqual(value)
    expect(safeJson(undefined)).toBe("undefined")
  })
})
