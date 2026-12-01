"use strict";

// Uses a real temporary directory: what matters here is which files survive.
const fs = require("fs");
const os = require("os");
const path = require("path");
const { syncCliAdapters } = require("../cli/adapter-sync");

describe("syncCliAdapters", () => {
  let tmp, dir;
  const originalFetch = global.fetch;

  beforeEach(() => {
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), "adapter-sync-"));
    dir = path.join(tmp, ".supercli", "adapters");
    fs.mkdirSync(dir, { recursive: true });
    jest.spyOn(process, "cwd").mockReturnValue(tmp);
    jest.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => {
    jest.restoreAllMocks();
    global.fetch = originalFetch;
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  function serve(sources, extra = []) {
    const adapters = Object.keys(sources).map(name => ({ name, execution_context: "cli", updated_at: "2026-01-01" }));
    global.fetch = jest.fn(async (url) => {
      const m = url.match(/\/api\/adapters\/(.+)\/source$/);
      if (!m) return { ok: true, json: async () => ({ adapters: [...adapters, ...extra] }) };
      const source = sources[m[1]];
      return source === null ? { ok: false, status: 404 } : { ok: true, json: async () => ({ source }) };
    });
    return syncCliAdapters("http://server");
  }
  const file = name => path.join(dir, name);
  const read = name => fs.readFileSync(file(name), "utf-8");

  test("throws when the adapter list cannot be fetched", async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 503 }));
    await expect(syncCliAdapters("http://server")).rejects.toThrow("Failed to fetch adapters: 503");
  });

  test("writes CLI adapters with a metadata header and ignores server ones", async () => {
    const result = await serve({ one: "// one" }, [{ name: "srv", execution_context: "server" }]);
    expect(result).toEqual({ total: 1, synced: 1, failed: 0 });
    expect(read("one.js")).toMatch(/@name one[\s\S]*@context cli[\s\S]*\/\/ one/);
    expect(fs.existsSync(file("srv.js"))).toBe(false);
  });

  test("counts a failed source fetch", async () => {
    expect(await serve({ one: null })).toEqual({ total: 1, synced: 0, failed: 1 });
  });

  test("never deletes a handwritten adapter", async () => {
    fs.writeFileSync(file("mine.js"), "// handwritten");
    await serve({});
    expect(read("mine.js")).toBe("// handwritten");
  });

  test("never overwrites a handwritten adapter with the same name", async () => {
    fs.writeFileSync(file("one.js"), "// handwritten");
    const result = await serve({ one: "// server" });
    expect(result).toEqual({ total: 1, synced: 0, failed: 0, skipped: ["one"] });
    expect(read("one.js")).toBe("// handwritten");
  });

  test("updates and then removes a file it wrote", async () => {
    await serve({ one: "// v1" });
    expect(await serve({ one: "// v2" })).toMatchObject({ synced: 1 });
    expect(read("one.js")).toContain("// v2");
    await serve({});
    expect(fs.existsSync(file("one.js"))).toBe(false);
  });

  test("keeps local edits to a synced file", async () => {
    await serve({ one: "// v1" });
    fs.appendFileSync(file("one.js"), "\n// local edit");
    expect(await serve({ one: "// v2" })).toMatchObject({ skipped: ["one"] });
    await serve({});
    expect(read("one.js")).toContain("// local edit");
  });

  test("adopts an identical file left by an earlier version", async () => {
    await serve({ one: "// v1" });
    fs.unlinkSync(file(".synced.json"));
    expect(await serve({ one: "// v1" })).toMatchObject({ synced: 1 });
    await serve({});
    expect(fs.existsSync(file("one.js"))).toBe(false);
  });

  test("rejects names that would escape the adapters folder", async () => {
    expect(await serve({ "../../escape": "// bad" })).toMatchObject({ synced: 0, failed: 1 });
    expect(fs.existsSync(path.join(tmp, "escape.js"))).toBe(false);
  });
});
