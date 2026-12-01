"use strict";
const { hubFetch } = require("./hub-fetch");

/**
 * Sync CLI-context adapters from the server into ./.supercli/adapters.
 *
 * The folder may also hold handwritten adapters, so sync records a hash of
 * every file it writes and only overwrites or deletes a file that still
 * matches that record.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const MANIFEST = ".synced.json";
const SAFE_NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/;

const hash = (text) => crypto.createHash("sha256").update(text).digest("hex");

function readManifest(dir) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(dir, MANIFEST), "utf-8"));
    return new Map(Object.entries(data.files || {}));
  } catch {
    return new Map();
  }
}

function writeManifest(dir, managed) {
  const data = { version: 1, files: Object.fromEntries(managed) };
  fs.writeFileSync(path.join(dir, MANIFEST), JSON.stringify(data, null, 2) + "\n", "utf-8");
}

/** True when the file is exactly what a previous sync wrote. */
function isUntouched(filePath, recordedHash) {
  return !!recordedHash && hash(fs.readFileSync(filePath, "utf-8")) === recordedHash;
}

function render(adapter, source) {
  return `/**
 * @name ${adapter.name}
 * @description ${adapter.description || ""}
 * @context cli
 * @timeout ${adapter.timeout_ms || 30000}
 * @memory ${adapter.memory_limit_mb || 128}
 * @network ${adapter.allow_network || false}
 * @updated ${adapter.updated_at}
 */

${source}`;
}

async function syncCliAdapters(server) {
  const res = await hubFetch(`${server}/api/adapters`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`Failed to fetch adapters: ${res.status}`);
  const data = await res.json();
  const cliAdapters = (data.adapters || []).filter(a => a.execution_context === "cli");
  const wanted = new Set(cliAdapters.map(a => `${a.name}.js`));
  const adaptersDir = path.join(process.cwd(), ".supercli", "adapters");
  fs.mkdirSync(adaptersDir, { recursive: true });
  const managed = readManifest(adaptersDir);

  // Remove adapters the server dropped, but only files sync wrote and nobody edited
  for (const [file, recordedHash] of managed) {
    if (wanted.has(file)) continue;
    const filePath = path.join(adaptersDir, file);
    if (SAFE_NAME.test(file) && fs.existsSync(filePath) && isUntouched(filePath, recordedHash)) {
      fs.unlinkSync(filePath);
    }
    managed.delete(file);
  }

  let synced = 0, failed = 0;
  const skipped = [];
  for (const adapter of cliAdapters) {
    try {
      if (!SAFE_NAME.test(String(adapter.name))) throw new Error("unsafe adapter name");
      const sourceRes = await hubFetch(`${server}/api/adapters/${adapter.name}/source`, { headers: { Accept: "application/json" } });
      if (!sourceRes.ok) throw new Error(`Failed to fetch source for ${adapter.name}`);
      const content = render(adapter, (await sourceRes.json()).source || "");
      const file = `${adapter.name}.js`;
      const filePath = path.join(adaptersDir, file);
      if (fs.existsSync(filePath) && !isUntouched(filePath, managed.get(file))
        && fs.readFileSync(filePath, "utf-8") !== content) {
        // stderr keeps JSON output on stdout parseable
        console.error(`Skipped adapter ${adapter.name}: ${filePath} was not written by sync or has local edits. Move it aside to sync.`);
        skipped.push(adapter.name);
        continue;
      }
      fs.writeFileSync(filePath, content, "utf-8");
      managed.set(file, hash(content));
      synced++;
    } catch (err) {
      console.error(`Failed to sync adapter ${adapter.name}:`, err.message);
      failed++;
    }
  }
  writeManifest(adaptersDir, managed);
  return { total: cliAdapters.length, synced, failed, ...(skipped.length ? { skipped } : {}) };
}

module.exports = { syncCliAdapters };
