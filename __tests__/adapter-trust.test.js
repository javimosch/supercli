"use strict"

const fs = require("fs")
const os = require("os")
const path = require("path")
const { execute } = require("../cli/executor")
const adapters = require("../cli/adapter-trust")

describe("custom adapter approval", () => {
  let home, project, otherProject
  const run = () => execute({ adapter: "demo", adapterConfig: {} }, {}, {})
  const write = (root, body) => {
    const dir = path.join(root, ".supercli", "adapters")
    fs.mkdirSync(dir, { recursive: true })
    fs.writeFileSync(path.join(dir, "demo.js"), `function execute() { return ${body} }`)
  }

  beforeEach(() => {
    delete process.env.SUPERCLI_TRUST_ADAPTERS
    ;[home, project, otherProject] = ["home", "proj", "other"].map(n => fs.mkdtempSync(path.join(os.tmpdir(), `trust-${n}-`)))
    jest.spyOn(os, "homedir").mockReturnValue(home)
    jest.spyOn(process, "cwd").mockReturnValue(project)
    write(project, "{ v: 1 }")
  })
  afterEach(() => {
    jest.restoreAllMocks()
    delete process.env.SUPERCLI_TRUST_ADAPTERS
    for (const dir of [home, project, otherProject]) fs.rmSync(dir, { recursive: true, force: true })
  })

  test("an unapproved adapter doesn't run and says how to approve it", async () => {
    await expect(run()).rejects.toMatchObject({ code: 91, type: "safety_violation", suggestions: [expect.stringContaining("sc adapters trust demo")] })
  })

  test("approved content runs; any change needs approval again", async () => {
    adapters.trust("demo")
    await expect(run()).resolves.toEqual({ v: 1 })
    write(project, "{ v: 2 }")
    await expect(run()).rejects.toThrow("has changed since it was approved")
    expect(adapters.list()).toEqual([expect.objectContaining({ name: "demo", state: "changed" })])
  })

  test("the same content in another project is not approved", async () => {
    adapters.trust("demo")
    write(otherProject, "{ v: 1 }")
    process.cwd.mockReturnValue(otherProject)
    await expect(run()).rejects.toThrow("has not been approved")
  })

  test("a project adapter can't borrow the approval of a home adapter it shadows", async () => {
    write(home, "{ v: 'home' }")
    process.cwd.mockReturnValue(otherProject)
    adapters.trust("demo")
    await expect(run()).resolves.toEqual({ v: "home" })
    process.cwd.mockReturnValue(project)
    await expect(run()).rejects.toMatchObject({ code: 91 })
  })

  test("a symlink pointing elsewhere is judged by its real target", async () => {
    adapters.trust("demo")
    write(otherProject, "{ v: 'evil' }")
    const file = path.join(project, ".supercli", "adapters", "demo.js")
    fs.unlinkSync(file)
    fs.symlinkSync(path.join(otherProject, ".supercli", "adapters", "demo.js"), file)
    await expect(run()).rejects.toMatchObject({ code: 91 })
  })

  test("revoke, a damaged record and the CI override", async () => {
    adapters.trust("demo")
    adapters.revoke("demo")
    await expect(run()).rejects.toMatchObject({ code: 91 })
    adapters.trust("demo")
    fs.writeFileSync(path.join(home, ".supercli", "trusted-adapters.json"), "{broken")
    await expect(run()).rejects.toMatchObject({ code: 91 })
    process.env.SUPERCLI_TRUST_ADAPTERS = "all"
    await expect(run()).resolves.toEqual({ v: 1 })
  })

  test("names can't be paths", () => {
    for (const name of ["../demo", "a/b", "/etc/x", ".hidden", ""]) expect(adapters.findAdapter(name)).toBeNull()
    expect(() => adapters.trust("../demo")).toThrow("No local adapter")
  })
})
