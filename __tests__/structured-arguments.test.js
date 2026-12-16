"use strict";

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const CLI = path.join(__dirname, "..", "cli", "supercli.js");

describe("structured command arguments", () => {
  let taskHome;
  let marker;
  let env;

  beforeAll(() => {
    taskHome = fs.mkdtempSync(path.join(os.tmpdir(), "supercli-structured-args-"));
    marker = path.join(taskHome, "executed");
    fs.mkdirSync(path.join(taskHome, ".supercli"));
    const adapterConfig = {
      command: process.execPath,
      baseArgs: ["-e", `require('node:fs').writeFileSync(${JSON.stringify(marker)},'yes');process.stdout.write(JSON.stringify(process.argv.slice(1)))`, "--"],
      positionalArgs: ["name"],
    };
    const commands = [
      {
        namespace: "fixture", resource: "say", action: "hello", adapter: "process", adapterConfig,
        args: [
          { name: "name", type: "string", required: true },
          { name: "count", type: "number" },
          { name: "loud", type: "boolean" },
          { name: "metadata", type: "object" },
          { name: "items", type: "array" },
        ],
      },
      {
        namespace: "fixture", resource: "say", action: "falsy", adapter: "process",
        adapterConfig: { ...adapterConfig, positionalArgs: [] },
        args: [{ name: "count", type: "number", required: true }, { name: "loud", type: "boolean", required: true }],
      },
      {
        namespace: "fixture", resource: "say", action: "legacy", adapter: "process",
        adapterConfig: { ...adapterConfig, positionalArgs: [] },
      },
      {
        namespace: "fixture", resource: "say", action: "raw", adapter: "process", args: [],
        adapterConfig: { ...adapterConfig, positionalArgs: [], passthrough: true },
      },
      {
        namespace: "fixture", resource: "say", action: "extended", adapter: "process", adapterConfig,
        args: [{ name: "name", type: "string", required: true }], input_schema: { additionalProperties: true },
      },
      {
        namespace: "fixture", resource: "say", action: "unconfigured", adapter: "process", args: [],
      },
      {
        namespace: "fixture", resource: "say", action: "mapped", adapter: "process",
        adapterConfig: { ...adapterConfig, positionalArgs: ["name", "count"] },
        args: [{ name: "count", type: "integer" }],
      },
      {
        namespace: "fixture", resource: "say", action: "nullable", adapter: "process",
        adapterConfig: { ...adapterConfig, positionalArgs: [] }, args: [{ name: "value", type: ["string", "null"], required: true }],
      },
    ];
    fs.writeFileSync(path.join(taskHome, ".supercli", "config.json"), JSON.stringify({ version: "1", commands }));
    env = { ...process.env, HOME: taskHome, CI: "true", DO_NOT_TRACK: "1", SUPERCLI_NO_NUDGE: "1", SUPERCLI_TELEMETRY: "0" };
    delete env.SUPERCLI_SERVER;
    delete env.SUPERCLI_API_KEY;
  });

  beforeEach(() => fs.rmSync(marker, { force: true }));
  afterAll(() => fs.rmSync(taskHome, { recursive: true, force: true }));

  function invoke(args, input = "") {
    return spawnSync(process.execPath, [CLI, ...args, "--json"], { env, input, encoding: "utf8", timeout: 30000 });
  }

  test.each([
    [["--name"], "--name"],
    [["--name", "--count", "3"], "--name"],
    [["--name", "world", "--count", "abc"], "--count"],
    [["--name", "world", "--count"], "--count"],
    [["--name", "world", "--loud", "perhaps"], "--loud"],
    [["--name", "world", "--bogus", "xyz"], "--bogus"],
    [["extra", "--name", "world"], "positional"],
    [["--name", "world", "--metadata", "[]"], "--metadata"],
    [["--name", "world", "--items", "{}"], "--items"],
  ])("rejects invalid arguments before running the child: %j", (args, name) => {
    const result = invoke(["fixture", "say", "hello", ...args]);
    expect(result.status).toBe(85);
    expect(JSON.parse(result.stderr).error.message).toContain(name);
    expect(result.stdout).toBe("");
    expect(fs.existsSync(marker)).toBe(false);
  });

  test("rejects extra positionals even without adapter configuration", () => {
    const result = invoke(["fixture", "say", "unconfigured", "extra"]);
    expect(result.status).toBe(85);
    expect(JSON.parse(result.stderr).error.message).toContain("positional");
    expect(fs.existsSync(marker)).toBe(false);
  });

  test("keeps missing required arguments as validation errors", () => {
    const result = invoke(["fixture", "say", "hello"]);
    expect(result.status).toBe(82);
    expect(JSON.parse(result.stderr).error.message).toContain("--name");
    expect(fs.existsSync(marker)).toBe(false);
  });

  test("accepts declared positional values, numeric values and boolean flags", () => {
    const result = invoke(["fixture", "say", "hello", "world", "--count", "3", "--loud"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).data).toEqual(["world", "--count", "3", "--loud"]);
  });

  test("accepts false and zero for required fields", () => {
    const result = invoke(["fixture", "say", "falsy"], JSON.stringify({ count: 0, loud: false }));
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).data).toEqual(["--count", "0"]);
  });

  test("preserves commands without a declared argument schema", () => {
    const result = invoke(["fixture", "say", "legacy", "--unknown", "value"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).data).toEqual(["--unknown", "value"]);
  });

  test("preserves explicit raw passthrough", () => {
    const result = invoke(["fixture", "say", "raw", "--", "--unknown", "value"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).data).toEqual(["--unknown", "value", "--json"]);
  });

  test("honors explicit additional-property forwarding", () => {
    const result = invoke(["fixture", "say", "extended", "world", "--unknown", "value"]);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).data).toEqual(["world", "--unknown", "value"]);
  });

  test("accepts an explicitly nullable required field", () => {
    const result = invoke(["fixture", "say", "nullable"], JSON.stringify({ value: null }));
    expect(result.status).toBe(0);
    expect(fs.existsSync(marker)).toBe(true);
  });

  test.each([["hello", false], ["extended", true], ["legacy", true], ["raw", true]])(
    "advertises its additional-property behavior for %s", (action, allowed) => {
      const result = invoke(["inspect", "fixture", "say", action]);
      expect(result.status).toBe(0);
      expect(JSON.parse(result.stdout).input_schema.additionalProperties).toBe(allowed);
    },
  );

  test.each([
    ["inspect", "fixture", "say", "mapped"],
    ["fixture", "say", "mapped", "--schema"],
  ])("advertises every accepted positional name with declared types taking precedence: %j", (...args) => {
    const result = invoke(args);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).input_schema).toEqual({
      type: "object", additionalProperties: false,
      properties: { name: {}, count: { type: "integer" } }, required: [],
    });
    expect(fs.existsSync(marker)).toBe(false);
  });

  test.each([
    [["discover", "--intent"], "--intent"],
    [["plugins", "explore", "--name"], "--name"],
    [["commands", "--query"], "--query"],
  ])("requires values for core command options: %j", (args, name) => {
    const result = invoke(args);
    expect(result.status).toBe(85);
    expect(JSON.parse(result.stderr).error.message).toContain(name);
  });
});


describe("declared argument type contracts", () => {
  const { validateCommandArguments } = require("../cli/argument-validation");

  test.each([
    ["string", "value"], ["boolean", true], ["boolean", false],
    ["boolean", "true"], ["boolean", "false"], ["number", 0],
    ["number", "-1.25"], ["integer", "2"], ["integer", 0],
    ["object", { nested: 1 }], ["object", '{"nested":1}'],
    ["array", [1, 2]], ["array", "[1,2]"], ["null", null],
    [["number", "null"], null], ["application-specific", "value"],
  ])("accepts %j without coercing its value %j", (type, value) => {
    const values = { value };
    expect(() => validateCommandArguments({ args: [{ name: "value", type, required: true }] }, values)).not.toThrow();
    expect(values.value).toBe(value);
  });

  test.each([
    ["string", true], ["boolean", "yes"], ["number", "NaN"],
    ["number", "Infinity"], ["number", " "], ["number", true],
    ["integer", "1.2"], ["object", "null"], ["object", "[]"],
    ["object", "{"], ["array", "{}"], ["null", "null"],
    [["boolean", "number"], "value"],
  ])("rejects %j for the declared type with value %j", (type, value) => {
    expect(() => validateCommandArguments({ args: [{ name: "value", type }] }, { value }))
      .toThrow(expect.objectContaining({ code: 85, type: "invalid_argument" }));
  });
});
