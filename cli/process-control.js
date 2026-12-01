"use strict"

/**
 * Stop a process and everything it started.
 *
 * Children stay in our process group so Ctrl-C still reaches them, which means
 * we find descendants through `ps` instead of signalling a group.
 */

const childProcess = require("child_process")

const KILL_GRACE_MS = 2000
const POLL_MS = 50

function descendants(rootPid) {
  const r = childProcess.spawnSync("ps", ["-A", "-o", "pid=,ppid="], { encoding: "utf-8", timeout: 5000 })
  if (!r || r.status !== 0 || typeof r.stdout !== "string") return []
  const byParent = new Map()
  for (const line of r.stdout.split("\n")) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number)
    if (!pid) continue
    if (!byParent.has(ppid)) byParent.set(ppid, [])
    byParent.get(ppid).push(pid)
  }
  const found = []
  const queue = [rootPid]
  while (queue.length) {
    for (const pid of byParent.get(queue.shift()) || []) {
      found.push(pid)
      queue.push(pid)
    }
  }
  return found
}

function signal(pid, sig) {
  try {
    process.kill(pid, sig)
    return true
  } catch {
    return false
  }
}

/**
 * SIGTERM the tree, then SIGKILL whatever is left after the grace period.
 * Resolves once the child has closed and its descendants are gone.
 */
function terminateTree(child, graceMs = KILL_GRACE_MS) {
  // Collect first: once the parent exits, its children are re-parented
  const others = new Set(child.pid ? descendants(child.pid) : [])
  let closed = false
  child.once("close", () => { closed = true })
  child.kill("SIGTERM")
  for (const pid of others) signal(pid, "SIGTERM")

  return new Promise((resolve) => {
    const deadline = Date.now() + graceMs
    const poll = () => {
      const alive = [...others].filter(pid => signal(pid, 0))
      if (closed && alive.length === 0) return resolve()
      if (Date.now() < deadline) return setTimeout(poll, POLL_MS)
      if (!closed) {
        for (const pid of descendants(child.pid)) alive.push(pid)
        child.kill("SIGKILL")
      }
      for (const pid of alive) signal(pid, "SIGKILL")
      resolve()
    }
    poll()
  })
}

module.exports = { terminateTree, descendants, KILL_GRACE_MS }
