# Custom Adapters

> ⚠️ **Deprecated runtime:** `vm2` will be removed no earlier than 2027-03-01. Custom adapters will move
> to separate processes inside `cell`, which isn't available in SuperCLI yet. See the
> [plan](plans/retire-js-adapters.md). The `vm2` sandbox described below shouldn't be relied on for
> untrusted code.

Custom adapters are JavaScript modules that extend supercli's execution capabilities. They can be created and managed entirely through the server UI, with integrated code editing, package management, and sandboxed execution.

## Approving local adapters

A local adapter runs only after you approve it, because it can arrive with a cloned project or a
server sync.

```bash
sc adapters list            # name, file and state: trusted, changed or untrusted
sc adapters trust my-adapter
sc adapters revoke my-adapter
```

Approval covers that file's path and contents; any change, including a sync update, needs approval
again. It does **not** cover other files or packages the adapter loads. Review before trusting, and
don't let an agent approve adapters for you. For disposable CI environments where you control every
adapter, `SUPERCLI_TRUST_ADAPTERS=all` turns the check off. Server-side execution isn't affected.

## Overview

Custom adapters allow you to define custom execution logic for commands. Unlike built-in adapters (http, openapi, mcp, shell, process), custom adapters are user-defined JavaScript functions that can:

- Execute arbitrary JavaScript code in a sandboxed environment
- Install and use NPM packages
- Run in either server context (on the server) or CLI context (synced to local CLI)
- Configure timeout, memory limits, and network access
- Be tested directly from the UI

## Execution Contexts

Custom adapters support two execution contexts:

### Server Context
- Adapter code runs on the supercli server
- Executes via vm2 sandbox
- When CLI delegates to server, the adapter runs server-side
- Ideal for adapters that need server resources or centralized execution

### CLI Context
- Adapter code syncs to local CLI via `supercli sync`
- Executes locally on the CLI machine using vm2 sandbox
- Stored in `.supercli/adapters/` directory
- Ideal for adapters that need local machine access (e.g., local databases, filesystem)

## Creating an Adapter

1. Navigate to `/adapters` in the server UI
2. Click "+ New Adapter"
3. Fill in the adapter details:
   - **Name**: Unique identifier (used as adapter name in commands)
   - **Description**: Human-readable description
   - **Execution Context**: "server" or "cli"
   - **Timeout**: Maximum execution time in milliseconds (default: 30000)
   - **Memory Limit**: Maximum memory in MB (default: 128)
   - **Network Access**: Allow NPM packages to make network requests (default: false)
4. Write your adapter code in the CodeMirror editor
5. Click "Save Adapter"

## Adapter Code Structure

Custom adapters must export an `execute` function:

```javascript
/**
 * @name my-adapter
 * @description My custom adapter
 * @context server
 */

async function execute(cmd, flags, context) {
  // cmd: Command object with namespace, resource, action, adapter, adapterConfig
  // flags: Command arguments/flags passed at runtime
  // context: Execution context (config, server, etc.)
  
  // Your custom logic here
  const result = {
    success: true,
    data: { /* your output */ }
  }
  
  return result
}

module.exports = { execute }
```

## Using Custom Adapters

Once created, custom adapters appear in the adapter dropdown when creating/editing commands:

1. Navigate to `/commands` in the server UI
2. Create or edit a command
3. Select your custom adapter from the "Custom" section of the adapter dropdown
4. Configure adapterConfig as needed by your adapter
5. Save the command

The command will now use your custom adapter for execution.

## Package Management

Custom adapters can depend on NPM packages:

1. Navigate to `/adapters/{name}/packages` for your adapter
2. Add packages by name (e.g., `axios`, `lodash`)
3. Click "Add Package" to install
4. Packages are installed in a node_modules directory for that adapter
5. Use packages in your adapter code via standard `require()`

```javascript
const axios = require('axios')

async function execute(cmd, flags, context) {
  const response = await axios.get('https://api.example.com/data')
  return { data: response.data }
}

module.exports = { execute }
```

### Package Operations

- **Add**: Install a new NPM package
- **Remove**: Uninstall a package
- **Prune**: Remove unused dependencies

## Testing Adapters

Server-context adapters can be tested directly from the UI:

1. Navigate to `/adapters`
2. Click "Test" on your adapter
3. Provide test flags (JSON object)
4. Click "Run Test"
5. View execution result, duration, and any errors

## CLI Sync

CLI-context adapters are synced to the local CLI via `supercli sync`:

```bash
export SUPERCLI_SERVER=http://localhost:3000
supercli sync
```

During sync:
- CLI-context adapters are fetched from the server
- Adapter source code is written to `.supercli/adapters/{name}.js`
- Metadata header is added to the file (timeout, memory, network settings)
- Sync result shows total, synced, and failed counts

Sync only overwrites or deletes files it wrote and that haven't changed since (tracked in
`.supercli/adapters/.synced.json`). Handwritten or locally edited adapters are kept; a name
clash is reported under `skipped`. Move the local file aside to take the server version.

Files synced by an earlier version aren't tracked yet. One that still matches the server is
adopted automatically. Others are kept, including adapters since removed from the server,
so review and delete those yourself.

## Security

Custom adapters run in a vm2 sandbox with:

- **Timeout**: Prevents infinite loops (configurable per adapter)
- **Memory limits**: Prevents memory exhaustion (configurable per adapter)
- **Network control**: Optional network access for NPM packages
- **Console sandboxing**: Console output is suppressed in sandbox

## API Endpoints

The server exposes the following API endpoints for custom adapters:

- `GET /api/adapters` - List all adapters
- `POST /api/adapters` - Create new adapter
- `GET /api/adapters/:name` - Get adapter metadata
- `GET /api/adapters/:name/source` - Get adapter source code
- `PUT /api/adapters/:name` - Update adapter
- `DELETE /api/adapters/:name` - Delete adapter
- `POST /api/adapters/:name/test` - Test adapter execution
- `POST /api/adapters/:name/packages` - Add package
- `DELETE /api/adapters/:name/packages/:package` - Remove package
- `POST /api/adapters/execute` - Execute adapter (for CLI delegation)

## Shell adapter placeholders

`{{name}}` in a shell script is replaced by a reference to an environment variable, so a
flag value is always data and always a single argument. `{{#name}}...{{/name}}` keeps its
body only when the flag is given. Scripts that mix placeholders with command substitution,
here-documents, arithmetic, `[[ ]]`, `${...}`, `eval`, `sh -c` or `ssh` are rejected. The
program you pass a value to can still interpret it, e.g. a value starting with `-`.

## Process adapter input and limits

- `adapterConfig.stdinArg`: name of a flag whose value is written to the program's stdin
  instead of its arguments. Use it for secrets and structured data. Only the Node.js `sc`
  supports this; don't rely on it with `sc-zig` or `sc-machin`.
- `adapterConfig.maxOutputBytes`: limit on captured stdout plus stderr (default 50 MiB).
  Going over it is an error; results are never silently cut off.
- On timeout, the program and the processes it started get `SIGTERM`, then `SIGKILL` after
  2 seconds. Commands configured as `detached` or `noTimeout` are unaffected until they use
  a timeout. A process that detaches itself first may escape.

## Server adapter packages: restrictions

- Only npm registry packages: a name, optionally with a version, `^` or `~` range, or tag.
  URLs, git, local paths and flags are rejected.
- Install scripts never run (`--ignore-scripts`). Packages that need them, such as many native
  modules, may not work.
- Pruning can only remove packages.
- This guards installation only. Any valid API key has full control of the server, because it can
  run adapter code. Only give keys to people and machines you trust that far.

