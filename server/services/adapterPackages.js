/**
 * npm packages for server adapters.
 *
 * Everything here comes from API requests, so: only registry names and plain
 * versions are accepted, npm runs without a shell, and package lifecycle
 * scripts never run on the host.
 */
const childProcess = require("child_process")
const fs = require("fs")
const path = require("path")
const { getStorage } = require("../storage/adapter")

const ADAPTER_PACKAGES_PREFIX = "adapter_packages:"
const ADAPTER_NAME = /^[a-zA-Z][a-zA-Z0-9_-]*$/
// A leading letter or digit rules out flags and relative paths
const PACKAGE_NAME = /^(?:@[a-zA-Z0-9~-][a-zA-Z0-9._~-]*\/)?[a-zA-Z0-9~][a-zA-Z0-9._~-]*$/
// Versions, ^ and ~ ranges, and dist-tags. No ":" or "/", so no URLs, git or files
const VERSION = /^[\^~]?[0-9a-zA-Z][0-9a-zA-Z.+-]*$/

function invalid(message) {
  return Object.assign(new Error(message), { code: 85, type: "invalid_argument", recoverable: false, status: 400 })
}

const adapterPackagesKey = (name) => `${ADAPTER_PACKAGES_PREFIX}${name}`

function adapterDirectory(name) {
  if (typeof name !== "string" || !ADAPTER_NAME.test(name)) throw invalid("invalid adapter name")
  return path.join(process.cwd(), "supercli_storage", "adapters", name)
}

/** Split and validate "name" or "name@version". */
function parseSpec(spec) {
  if (typeof spec !== "string") throw invalid("package must be a string")
  const at = spec.lastIndexOf("@")
  const name = at > 0 ? spec.slice(0, at) : spec
  const version = at > 0 ? spec.slice(at + 1) : null
  if (name.length > 214 || !PACKAGE_NAME.test(name)) throw invalid("invalid package name: only npm registry packages are allowed")
  if (version !== null && !VERSION.test(version)) throw invalid("invalid package version: use a version, a ^ or ~ range, or a tag")
  return { name, version }
}

const nameOf = (spec) => (spec.lastIndexOf("@") > 0 ? spec.slice(0, spec.lastIndexOf("@")) : spec)

function npm(args, cwd) {
  childProcess.execFileSync("npm", [args[0], "--ignore-scripts", "--no-audit", "--no-fund", "--", ...args.slice(1)],
    { cwd, stdio: "inherit" })
}

function uninstall(dir, specs) {
  if (!fs.existsSync(dir)) return
  for (const spec of specs) {
    try {
      // Entries stored by older versions may not be valid; never hand those to npm
      npm(["uninstall", parseSpec(spec).name], dir)
    } catch (err) {
      console.error("Failed to uninstall an adapter package:", err.message)
    }
  }
}

async function getAdapterPackages(name) {
  return await getStorage().get(adapterPackagesKey(name)) || []
}

async function addAdapterPackage(name, packageName, version = "latest") {
  const dir = adapterDirectory(name)
  const requested = parseSpec(packageName)
  const spec = !version || version === "latest" ? packageName : `${requested.name}@${version}`
  if (requested.version !== null && version && version !== "latest") throw invalid("give the version once")
  parseSpec(spec)

  const current = await getAdapterPackages(name)
  if (current.includes(spec)) return current

  fs.mkdirSync(dir, { recursive: true })
  const packageJsonPath = path.join(dir, "package.json")
  if (!fs.existsSync(packageJsonPath)) {
    fs.writeFileSync(packageJsonPath, JSON.stringify({ name, version: "1.0.0" }, null, 2))
  }
  try {
    npm(["install", spec], dir)
  } catch {
    throw Object.assign(new Error(`Failed to install package ${spec}`), { code: 105, type: "integration_error", recoverable: false })
  }
  const next = [...current, spec]
  await getStorage().set(adapterPackagesKey(name), next)
  return next
}

async function removeAdapterPackage(name, packageName) {
  const dir = adapterDirectory(name)
  const current = await getAdapterPackages(name)
  const target = typeof packageName === "string" ? nameOf(packageName) : ""
  const removed = current.filter(spec => nameOf(spec) === target)
  if (removed.length === 0) return current
  const next = current.filter(spec => nameOf(spec) !== target)
  await getStorage().set(adapterPackagesKey(name), next)
  uninstall(dir, removed.slice(0, 1))
  return next
}

/** Prune: the new list can only drop packages. Installing goes through addAdapterPackage. */
async function setAdapterPackages(name, packages) {
  const dir = adapterDirectory(name)
  if (!Array.isArray(packages)) throw invalid("packages must be an array")
  const current = await getAdapterPackages(name)
  if (packages.some(spec => !current.includes(spec))) throw invalid("packages can only remove entries; add packages one at a time")
  uninstall(dir, current.filter(spec => !packages.includes(spec)))
  await getStorage().set(adapterPackagesKey(name), packages)
  return packages
}

module.exports = { adapterPackagesKey, parseSpec, getAdapterPackages, addAdapterPackage, removeAdapterPackage, setAdapterPackages }
