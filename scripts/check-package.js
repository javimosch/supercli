#!/usr/bin/env node
"use strict"

/**
 * Check what `npm publish` would ship: nothing outside the expected paths,
 * nothing git doesn't track (releases are published from a working checkout),
 * and no packaged file requiring a local file that was left out.
 */

const fs = require("fs")
const path = require("path")
const { execFileSync } = require("child_process")

const ROOT = path.join(__dirname, "..")
const ALLOWED = /^(cli|server|skills)\/|^(package\.json|README\.md|LICENSE|CHANGELOG\.md|\.env\.example)$/
const LOCAL_REQUIRE = /require\(\s*["'](\.{1,2}\/[^"']+)["']\s*\)/g

const out = execFileSync("npm", ["pack", "--dry-run", "--ignore-scripts", "--json"], { cwd: ROOT, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] })
const files = new Set(JSON.parse(out)[0].files.map(f => f.path))
const problems = []
const tracked = new Set(execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 }).split("\0"))

for (const file of files) {
  if (!ALLOWED.test(file)) problems.push(`unexpected file in package: ${file}`)
  if (!tracked.has(file)) problems.push(`file not tracked by git: ${file}`)
  if (!file.endsWith(".js")) continue
  const source = fs.readFileSync(path.join(ROOT, file), "utf-8")
  for (const [, request] of source.matchAll(LOCAL_REQUIRE)) {
    let resolved
    try {
      resolved = require.resolve(path.resolve(ROOT, path.dirname(file), request))
    } catch {
      continue // not a real file here, e.g. an example inside a template string
    }
    const target = path.relative(ROOT, resolved).split(path.sep).join("/")
    if (!files.has(target)) problems.push(`${file} requires ${target}, which is not packaged`)
  }
}

if (problems.length) {
  console.error(problems.join("\n"))
  process.exit(1)
}
console.log(`ok: package contents (${files.size} files)`)
