"use strict"

// Runs a real shell: the point is what the shell does with hostile values.
const fs = require("fs")
const os = require("os")
const path = require("path")
const { execute } = require("../cli/adapters/shell")
const { buildScript } = require("../cli/shell-template")

describe("shell adapter treats flag values as data", () => {
  let dir
  beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), "shell-inj-")) })
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }))

  const run = (script, flags) => execute({ adapterConfig: { script, parseJson: false } }, flags)
  const payloads = mark => [
    `$(touch ${mark})`, `\`touch ${mark}\``, `x; touch ${mark}`, `x' ; touch ${mark} ; '`,
    `x" ; touch ${mark} ; "`, `x\\" ; touch ${mark} ; \\"`, `x\ntouch ${mark}`, `a && touch ${mark}`
  ]

  test.each([
    ["unquoted", "printf '%s' {{v}}"],
    ["double quoted", "printf '%s' \"{{v}}\""],
    ["single quoted", "printf '%s' '{{v}}'"],
    ["after a comment with a quote", "# don't\nprintf '%s' {{v}}"]
  ])("%s placeholder", async (_, script) => {
    const mark = path.join(dir, "mark")
    for (const payload of payloads(mark)) {
      await expect(run(script, { v: payload })).resolves.toEqual({ raw: payload })
      expect(fs.existsSync(mark)).toBe(false)
    }
  })

  test("a value is one argument, with no splitting or globbing", async () => {
    await expect(run("printf '[%s]' {{v}}", { v: "a  b *" })).resolves.toEqual({ raw: "[a  b *]" })
  })

  test("a value containing a placeholder is not expanded again", async () => {
    await expect(run("printf '%s|%s' {{a}} {{b}}", { a: "{{b}}", b: "x" })).resolves.toEqual({ raw: "{{b}}|x" })
  })

  test("optional sections follow whether the flag was given", async () => {
    const script = "printf '[%s]' a {{#media}}--media {{media}}{{/media}}"
    await expect(run(script, {})).resolves.toEqual({ raw: "[a]" })
    await expect(run(script, { media: "p q.png" })).resolves.toEqual({ raw: "[a][--media][p q.png]" })
  })

  test.each([
    "echo $(printf {{v}})", "echo `printf {{v}}`", "cat <<E\n{{v}}\nE", "echo $(({{v}}))",
    "[[ {{v}} -eq 1 ]]", "eval echo {{v}}", "bash -c 'echo {{v}}'", "ssh host echo {{v}}", "echo \\{{v}}"
  ])("rejects an unsafe template: %j", (script) => {
    expect(() => buildScript(script, { v: "x" })).toThrow()
  })

  test("scripts without placeholders may use any construct", () => {
    expect(() => buildScript("echo $(date)", { json: true })).not.toThrow()
  })
})
