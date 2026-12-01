"use strict"

/**
 * Fill {{name}} placeholders in a shell adapter script.
 *
 * Flag values are untrusted, so they never become part of the script text.
 * Each placeholder turns into a reference to an environment variable, quoted
 * to suit where it sits. The shell does not re-parse an expanded variable.
 *
 * {{#name}}...{{/name}} keeps its body only when the flag was given.
 */

const OUTPUT_FLAGS = ["human", "json", "compact"]
const PLACEHOLDER = /^\{\{([A-Za-z0-9_-]+)\}\}/
// Where quoting rules change, or where a shell evaluates expanded text again
const UNSUPPORTED = /\$\(|`|<<|\(\(|\[\[|\$\{|\$'|\beval\b|\b(?:ba|z)?sh\s+-\w*c\b|\bssh\b/

function invalid(message) {
  return Object.assign(new Error(message), { code: 85, type: "invalid_argument", recoverable: false })
}

function isGiven(flags, name) {
  const v = flags[name]
  return !OUTPUT_FLAGS.includes(name) && v !== undefined && v !== null && v !== false && v !== ""
}

function expandSections(script, flags) {
  return script.replace(/\{\{#([A-Za-z0-9_-]+)\}\}([\s\S]*?)\{\{\/\1\}\}/g,
    (_, name, body) => (isGiven(flags, name) ? body : ""))
}

function buildScript(template, flags) {
  const script = expandSections(template, flags)
  const env = {}
  const names = new Map()
  let out = ""
  let quote = null // null, "'" or '"'

  for (let i = 0; i < script.length;) {
    const match = script.slice(i).match(PLACEHOLDER)
    const name = match && match[1]
    if (name && !OUTPUT_FLAGS.includes(name) && Object.prototype.hasOwnProperty.call(flags, name)) {
      if (!names.has(name)) {
        names.set(name, `SUPERCLI_ARG_${names.size}`)
        env[names.get(name)] = String(flags[name])
      }
      const ref = `\${${names.get(name)}}`
      if (quote === '"') out += ref
      else if (quote === "'") out += `'"${ref}"'`
      else out += `"${ref}"`
      i += match[0].length
      continue
    }

    const ch = script[i]
    if (ch === "\\" && quote !== "'") {
      if (PLACEHOLDER.test(script.slice(i + 1))) throw invalid("Shell script has a backslash before a placeholder")
      out += script.slice(i, i + 2)
      i += 2
      continue
    }
    if (!quote && ch === "#" && (i === 0 || /[\s;&|(]/.test(script[i - 1]))) {
      // Copy comments whole, so quotes inside them don't change the quote state
      const end = script.indexOf("\n", i)
      const stop = end === -1 ? script.length : end
      out += script.slice(i, stop)
      i = stop
      continue
    }
    if (ch === quote) quote = null
    else if (!quote && (ch === "'" || ch === '"')) quote = ch
    out += ch
    i++
  }

  if (names.size && UNSUPPORTED.test(template)) {
    throw invalid("Shell script mixes placeholders with a construct where values can't be passed safely " +
      "(command substitution, here-document, arithmetic, [[ ]], ${...}, eval, sh -c or ssh). Use the process adapter.")
  }
  return { script: out, env }
}

module.exports = { buildScript }
