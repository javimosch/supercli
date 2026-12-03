"use strict";

// A trailing --json or --human is SuperCLI's output flag. After "--" nothing is touched.
function explicitArgs(args) {
  const separator = args.indexOf("--")
  if (separator >= 0) return [...args.slice(0, separator), ...args.slice(separator + 1)]
  let end = args.length
  while (end > 0 && (args[end - 1] === "--json" || args[end - 1] === "--human")) end--
  return args.slice(0, end)
}

function findNamespacePassthrough(config, positional, rawArgs) {
  const namespace = positional[0]
  if (!namespace || !config || !Array.isArray(config.commands)) return null

  const passthroughCommand = config.commands.find(c => (
    c.namespace === namespace &&
    c.resource === "_" &&
    c.action === "_" &&
    c.adapterConfig &&
    c.adapterConfig.passthrough === true
  )) || config.commands.find(c => (
    c.namespace === namespace &&
    c.adapterConfig &&
    c.adapterConfig.passthrough === true
  ))
  if (!passthroughCommand) return null

  const namespaceIndex = rawArgs.indexOf(namespace)
  const passthroughArgs = namespaceIndex >= 0 ? rawArgs.slice(namespaceIndex + 1) : []

  // The documented "<ns> _ _ ..." form: forward what follows, not what a flag parser kept
  if (passthroughArgs[0] === "_" && passthroughArgs[1] === "_" && passthroughCommand.resource === "_") {
    return { namespace, command: passthroughCommand, passthroughArgs: explicitArgs(passthroughArgs.slice(2)) }
  }

  const maybeResource = passthroughArgs[0]
  const maybeAction = passthroughArgs[1]
  const hasExactCommand = (
    typeof maybeResource === "string" &&
    typeof maybeAction === "string" &&
    !maybeResource.startsWith("-") &&
    !maybeAction.startsWith("-") &&
    config.commands.some(c => (
      c.namespace === namespace &&
      c.resource === maybeResource &&
      c.action === maybeAction
    ))
  )

  if (hasExactCommand) return null

  return {
    namespace,
    command: passthroughCommand,
    passthroughArgs
  }
}

module.exports = { findNamespacePassthrough }
