#!/usr/bin/env node
"use strict"

/**
 * Keep the public plugin count in line with plugins/catalog.json.
 *
 * Usage:
 *   node scripts/sync-plugin-count.js           rewrite marked text
 *   node scripts/sync-plugin-count.js --check   fail on stale or unmarked counts
 *   node scripts/sync-plugin-count.js --github  update the GitHub repo description
 *
 * @module sync-plugin-count
 */

const fs = require("fs")
const path = require("path")
const { execFileSync } = require("child_process")

const ROOT = path.join(__dirname, "..")
const FILES = ["README.md", "docs/index.html"]
const REPO = "javimosch/supercli"
const STEP = 500
const MARKED = /(<!-- plugin-count -->)(.*?)(<!-- \/plugin-count -->)/g
// "999+" on its own, or a large number followed closely by what it counts
const UNMARKED = /\b(?:\d{1,3}(?:,\d{3})+|\d{3,})\+|\b(?:\d{1,3}(?:,\d{3})+|\d{3,})\s+(?:[\w-]+\s+){0,2}(?:plugins?|tools|binaries)\b/i
const DESCRIPTION_COUNT = /\b(?:\d{1,3}(?:,\d{3})+|\d{3,})\+/

/** Round the catalog count down to a step, e.g. 10246 -> "10,000+". */
function label(count) {
  if (!Number.isInteger(count) || count < STEP) throw new Error(`Unexpected plugin count: ${count}`)
  return `${(Math.floor(count / STEP) * STEP).toLocaleString("en-US")}+`
}

function sync(text, value) {
  return text.replace(MARKED, (_, open, __, close) => `${open}${value}${close}`)
}

/** Return a list of problems found in one file's content. */
function problems(file, text, value) {
  const found = []
  let markers = 0
  text.split("\n").forEach((line, i) => {
    for (const m of line.matchAll(MARKED)) {
      markers++
      if (m[2] !== value) found.push(`${file}:${i + 1} says ${m[2]}, expected ${value}`)
    }
    const rest = line.replace(MARKED, "")
    // Opt a line out when its number counts something else
    const stray = !line.includes("<!-- not-plugin-count -->") && rest.match(UNMARKED)
    if (stray) found.push(`${file}:${i + 1} has an unmarked count: "${stray[0]}"`)
  })
  if (markers === 0) found.push(`${file} has no plugin-count markers`)
  return found
}

function updateDescription(value) {
  const gh = args => execFileSync("gh", args, { encoding: "utf-8", timeout: 10000, stdio: ["ignore", "pipe", "pipe"] })
  const current = JSON.parse(gh(["repo", "view", REPO, "--json", "description"])).description
  if (!DESCRIPTION_COUNT.test(current)) {
    console.error("plugin-count: no count found in the GitHub description, leaving it alone")
    return
  }
  const next = current.replace(DESCRIPTION_COUNT, value)
  if (next === current) return
  gh(["repo", "edit", REPO, "--description", next])
  console.error(`plugin-count: GitHub description now says ${value}`)
}

function main(argv) {
  const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "plugins", "catalog.json"), "utf-8"))
  const value = label(catalog.count)

  if (argv.includes("--github")) {
    try {
      updateDescription(value)
    } catch (err) {
      console.error(`plugin-count: ${String(err.stderr || err.message).trim().split("\n")[0]}`)
      process.exitCode = 1
    }
    return
  }

  const check = argv.includes("--check")
  const found = []
  for (const file of FILES) {
    const target = path.join(ROOT, file)
    const text = fs.readFileSync(target, "utf-8")
    if (check) found.push(...problems(file, text, value))
    else if (sync(text, value) !== text) {
      fs.writeFileSync(target, sync(text, value))
      console.log(`Updated ${file} to ${value}`)
    }
  }
  if (found.length) {
    console.error(found.join("\n"))
    process.exitCode = 1
  } else if (check) console.log(`Plugin counts are in sync (${value})`)
}

if (require.main === module) main(process.argv.slice(2))

module.exports = { label, sync, problems }
