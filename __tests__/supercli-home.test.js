"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const CLI = path.join(__dirname, "..", "cli", "supercli.js");

describe("SUPERCLI_HOME state-dir isolation", () => {
  let fakeHome;
  let customSupercliHome;

  beforeEach(() => {
    fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), "supercli-fake-home-"));
    customSupercliHome = fs.mkdtempSync(path.join(os.tmpdir(), "supercli-custom-home-"));
  });

  afterEach(() => {
    fs.rmSync(fakeHome, { recursive: true, force: true });
    fs.rmSync(customSupercliHome, { recursive: true, force: true });
  });

  test("plugins install/remove with SUPERCLI_HOME leaves $HOME/.supercli untouched", () => {
    const env = {
      ...process.env,
      HOME: fakeHome,
      USERPROFILE: fakeHome,
      SUPERCLI_HOME: customSupercliHome,
      SUPERCLI_TELEMETRY: "0",
      SUPERCLI_NO_NUDGE: "1",
    };
    delete env.SUPERCLI_SERVER;

    const installOut = execFileSync(
      process.execPath,
      [CLI, "plugins", "install", "./plugins/100-exercises-to-learn-rust", "--on-conflict", "replace", "--json"],
      { cwd: path.join(__dirname, ".."), env, encoding: "utf-8", timeout: 15000 }
    );
    expect(JSON.parse(installOut).ok).toBe(true);

    const customLock = path.join(customSupercliHome, "plugins", "plugins.lock.json");
    expect(fs.existsSync(customLock)).toBe(true);
    const lockData = JSON.parse(fs.readFileSync(customLock, "utf-8"));
    expect(lockData.installed["100-exercises-to-learn-rust"]).toBeDefined();

    // $HOME/.supercli must not be created or modified
    expect(fs.existsSync(path.join(fakeHome, ".supercli"))).toBe(false);

    const removeOut = execFileSync(
      process.execPath,
      [CLI, "plugins", "remove", "100-exercises-to-learn-rust", "--json"],
      { cwd: path.join(__dirname, ".."), env, encoding: "utf-8", timeout: 15000 }
    );
    expect(JSON.parse(removeOut).ok).toBe(true);
    expect(fs.existsSync(path.join(fakeHome, ".supercli"))).toBe(false);
  });

  test("core state modules resolve paths under SUPERCLI_HOME", () => {
    const prevHome = process.env.HOME;
    const prevSupercliHome = process.env.SUPERCLI_HOME;
    try {
      process.env.HOME = fakeHome;
      process.env.SUPERCLI_HOME = customSupercliHome;

      jest.resetModules();
      const pluginsStore = require("../cli/plugins-store");
      expect(pluginsStore.SUPERCLI_DIR).toBe(customSupercliHome);
      expect(pluginsStore.SUPERCLI_LOCAL_LOCK_FILE).toBe(
        path.join(customSupercliHome, "plugins", "plugins.lock.json")
      );

      const configCore = require("../cli/config-core");
      expect(configCore.cacheFilePath()).toBe(path.join(customSupercliHome, "config.json"));
      configCore.writeCache({ version: "1", ttl: 60, mcp_servers: [], specs: [], commands: [] });
      expect(fs.existsSync(path.join(customSupercliHome, "config.json"))).toBe(true);
      expect(fs.existsSync(path.join(fakeHome, ".supercli"))).toBe(false);

      const serve = require("../cli/serve");
      expect(serve.PID_FILE).toBe(path.join(customSupercliHome, "daemon.pid"));
      expect(serve.TOKEN_FILE).toBe(path.join(customSupercliHome, "shutdown.token"));
      expect(serve.STATS_FILE).toBe(path.join(customSupercliHome, "daemon-stats.json"));

      const mcpDaemon = require("../cli/mcp-daemon");
      expect(mcpDaemon.SOCKET_PATH).toBe(path.join(customSupercliHome, "mcp-daemon.sock"));
      expect(mcpDaemon.PID_FILE).toBe(path.join(customSupercliHome, "mcp-daemon.pid"));
    } finally {
      if (prevHome === undefined) delete process.env.HOME;
      else process.env.HOME = prevHome;
      if (prevSupercliHome === undefined) delete process.env.SUPERCLI_HOME;
      else process.env.SUPERCLI_HOME = prevSupercliHome;
    }
  });
});
