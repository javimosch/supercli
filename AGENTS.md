# supercli Agent Instructions

## Choosing the right sc binary

There are three implementations of `sc`. Pick the one that fits your use case:

| Feature | `sc-zig` | `sc` (Node.js) | `sc-machin` |
|---|---|---|---|
| Language | Zig | Node.js | MFL (machin) |
| Plugin discover / explore | ✅ | ✅ | ✅ |
| Execute plugin commands | ✅ | ✅ | ✅ |
| Plugin install | ✅ (delegates to `sc`) | ✅ native | ✅ (delegates to `sc`) |
| Plugin update (`plugins update`) | ✅ native | ✅ native | ✅ (delegates to `sc`) |
| MCP server (`mcp serve`) | ❌ | ❌ | ✅ |
| MCP client adapter | ❌ | ✅ | ❌ |
| HTTP adapter | ❌ | ✅ | ❌ |
| Built-in `skills.match` tool | ❌ | ❌ | ✅ |
| Built-in `rtk` passthrough | ❌ | ❌ | ✅ |
| Single binary, no runtime | ✅ | ❌ (needs Node.js) | ✅ |
| Startup speed | fastest | moderate | fast |

**When to use which:**
- **`sc-zig`** — default for plugin discovery and command execution. Fastest, single binary, no runtime needed.
- **`sc` (Node.js)** — when you need MCP client adapter, HTTP adapter, or plugin installs (sc-zig delegates to it). Also installed as `sc-node` so all three names match the `sc-<impl>` convention.
- **`sc-machin`** — when you need an MCP **server** exposing all SuperCLI commands to AI agents (Claude Code, Claude Desktop). Also has built-in `skills.match` (keyword-based skill discovery) and `rtk` passthrough (token-reduced directory/git ops). See skill: `sc-machin-mcp`.

**If stuck on one implementation, try another:**
- `sc-zig` crashes or missing feature → fall back to `sc` (Node.js), the reference implementation
- `sc` too slow for repeated calls → switch to `sc-zig`
- Need to expose SuperCLI to an MCP client → use `sc-machin mcp serve`
- `sc-machin` missing a feature → fall back to `sc` (Node.js), which has the full adapter set

**Daemons (sc only):** `sc daemon start|stop|status` manages the bookkeeper `serve` on 127.0.0.1:8320 (`/_health`, `/_shutdown`); `status` exits 3 when stopped. `sc mcp daemon` is a DIFFERENT daemon — the MCP server pool over a Unix socket. sc-zig and sc-machin have no `daemon` verb; the legacy `node cli/daemon.js --daemon` entry was removed — `sc daemon start` is the only path.

**Agent install (no sudo required):**
```bash
# sc-zig (recommended default)
curl -sSL https://github.com/javimosch/supercli/releases/download/v0.1.2-zig/install.sh | bash -s -- --path ~/.local/bin
# or manual:
curl -sL https://github.com/javimosch/supercli/releases/download/v0.1.2-zig/sc-zig-linux-amd64 -o ~/.local/bin/sc-zig && chmod +x ~/.local/bin/sc-zig

# sc-machin (MCP server) — portable Linux build: see supercli-machin-cli/README.md
cd supercli-machin-cli && bash build.sh
# Then register with Claude Code:
# claude mcp add supercli -s user -- "$(pwd)/sc-machin" mcp serve
```

## Plugin registry sync (no auto-sync)

The plugin catalog is **not** auto-synced on startup, `explore`, or `install`.
An old `sc` binary can still fetch new plugins — registry content is
decoupled from the CLI version — but you must update explicitly:

```bash
sc plugins update            # fetch remote catalog + extract changed plugins
sc plugins update --check    # dry run: report what would change
```

It fetches `plugins/catalog.json` from GitHub `master`, diffs checksums vs
`~/.supercli/plugins/remote-catalog.json`, then downloads the repo tarball
and extracts only added/changed plugin dirs into
`~/.supercli/plugins/bundled/`.

`plugins explore` emits a staleness hint when the local catalog is missing
or older than 14 days (`catalog_age_days` + `suggestion` in JSON, stderr
line in human mode) — implemented identically in all three binaries.

## Using SuperCLI (for agents)

When working with supercli, use the CLI itself for discovery. Do NOT search
the filesystem (`plugins/`, `grep`, `glob`) — the CLI has built-in filters.

```bash
# Start here — get bootstrap guidance (works with both sc and sc-zig)
sc-zig --json
# or
sc --json

# Explore plugins by name/description (instead of grepping plugin.json files)
sc-zig plugins explore --name <query> --json

# Filter by tags
sc-zig plugins explore --tags <tag1>,<tag2> --json

# Install a plugin (delegates to Node.js sc internally)
sc-zig plugins install <name>

# List all available commands
sc-zig commands --query <keyword> --limit 50 --json

# Inspect a command's schema (includes arg types + positional markers)
sc-zig inspect <namespace> <resource> <action> --json

# Execute a command
sc-zig <namespace> <resource> <action> --flag value --json
```

**Key rules:**
- `sc-zig plugins explore --name <query> --json` — never grep/glob the `plugins/` directory
- `sc-zig --json` first — the CLI guides itself from there
- `--json` flag for machine-readable output in all commands
- Read `inspect` output before running a command — it shows which args are positional

## Agent Memory Workflow (example)

```bash
# 1. Find a memory plugin
sc-zig plugins explore --name memory --json

# 2. Install it (requires Node.js sc in PATH)
sc-zig plugins install agentmemory-cli

# 3. Save a memory
sc-zig agentmemory-cli memory save --text "User name is Javi" --project myproject --json

# 4. Search memories (query is positional — use --query flag, Zig CLI routes it correctly)
sc-zig agentmemory-cli memory search --query Javi --json

# 5. List memories
sc-zig agentmemory-cli memory list --json
```

## Arg handling notes

The Zig CLI parses `--flag value` as flag=value (not `--flag=value`). Inspect output marks positional args with `"positional": true` — those are passed as bare values before named flags when the command is executed.

Node.js `sc` also accepts these patterns:
```bash
# Find plugins for a task
sc discover --intent "<task>" --json
# Learn about a plugin
sc plugins learn <name> --json
```

## Adding a New Bundled Plugin

When adding a new bundled plugin, create files ONLY inside `plugins/<name>/`.
**Never edit** `plugins/plugins.json` or `cli/plugin-install-guidance.js` for new bundled plugins.

### Required files

1. **`plugins/<name>/plugin.json`** — Manifest with metadata, checks, commands
2. **`plugins/<name>/meta.json`** — Registry metadata:
   ```json
   {
     "description": "Plugin description for registry discovery",
     "tags": ["tag1", "tag2"],
     "has_learn": true
   }
   ```

### Optional files

- **`plugins/<name>/install-guidance.json`** — Install steps (if not embedded in meta.json):
  ```json
  {
    "plugin": "name",
    "binary": "binary-name",
    "check": "binary --version",
    "install_steps": ["step1", "step2"],
    "note": "Optional note"
  }
  ```
- **`plugins/<name>/skills/quickstart/SKILL.md`** — Agent usage guide (set `has_learn: true` in meta.json)
- **`plugins/<name>/README.md`** — Human documentation

### Why this convention?

The old method required editing shared files (`plugins/plugins.json`, `cli/plugin-install-guidance.js`)
which caused merge conflicts between parallel plugin PRs. The new `meta.json` convention keeps each
plugin fully isolated — adding a plugin is just creating files in its own directory.

Existing plugins using the old method continue to work (retrocompatible), but all new bundled plugins
must use the isolated approach.

### Quick example: adding a "mytool" plugin

```
plugins/mytool/
├── plugin.json              # Required: manifest with commands
├── meta.json                # Required: description, tags, has_learn
├── install-guidance.json    # Optional: install steps
├── skills/quickstart/SKILL.md  # Optional: agent guide (if has_learn: true)
└── README.md                # Optional: human docs
```

No edits to any file outside `plugins/mytool/` are needed.

### catalog.json is auto-generated

**Do NOT manually edit `plugins/catalog.json`** — it's a build artifact that is automatically regenerated.

**What it does:**
- Scans all `plugins/<name>/` directories
- Creates checksums from `plugin.json` + `meta.json` content
- Lists all available plugins with their checksums
- Used by the CLI to detect plugin updates (by comparing checksums)

**How it's generated:**
- Automatically by `scripts/generate-catalog.js`
- Uses `git ls-files` to only include git-tracked plugins (skips gitignored dirs)
- Generates SHA256 checksums from plugin manifests
- Outputs to `plugins/catalog.json`

**Auto-regeneration:**
- GitHub Actions (`.github/workflows/catalog.yml`) auto-regenerates it when:
  - Any file in `plugins/` changes
  - The `generate-catalog.js` script changes

**For local testing:**
```bash
node scripts/generate-catalog.js
```

When adding a new plugin, simply commit the plugin files — GitHub Actions will handle catalog regeneration automatically.

## Plugin Description Enhancement Pipeline

When improving plugin descriptions, use this workflow:

1. **Refresh dump**: `bun marketing/dump-plugins.ts` — reads all `plugins/<name>/plugin.json` + `meta.json`
2. **Generate suggestions**: `bun batch-enhance-descriptions.ts` — finds plugins with <30 char descriptions, generates scored suggestions → `description-enhancements.json`
3. **Apply to dump**: `bun apply-description-enhancements.ts` — auto-applies high-confidence (>=85%) suggestions to `marketing/plugins-dump.json`
4. **Apply to plugin files**: `node scripts/apply-enhancements-and-install-guidance.js` — propagates descriptions from dump to `plugins/<name>/meta.json` and `plugin.json`, and creates missing `install-guidance.json` files
5. **Regenerate catalog**: `node scripts/generate-catalog.js` — updates `plugins/catalog.json`

### Install-guidance.json convention

If `install_guidance` is defined in `plugin.json` but no separate `install-guidance.json` exists, the apply script auto-creates one from the plugin.json data.

## Plugin Count

Don't hardcode plugin counts. `plugins/catalog.json` (`count`) is the source of truth.
In `README.md` and `docs/index.html`, wrap any count in
`<!-- plugin-count -->…<!-- /plugin-count -->`; elsewhere write "thousands of plugins".

- `node scripts/sync-plugin-count.js` rewrites marked text (CI does this after regenerating the catalog)
- `node scripts/sync-plugin-count.js --check` fails on stale or unmarked counts
- `git config core.hooksPath .githooks` enables the pre-push hook that updates the GitHub repo description

## Other Agent Instructions

- Keep source files under 500 LOC
- Use Markdown for all documentation
- Follow existing code conventions
- Never commit secrets or credentials

## sc-zig Release Process

### Manual Release (Current - Recommended)

The manual release process is simple, reliable, and currently recommended:

```bash
# 1. Build all platform binaries
cd supercli-zig-cli
bash build-release.sh

# 2. Create GitHub release with all assets
gh release create v0.1.1-zig --title "SuperCLI Zig v0.1.1" \
  supercli-zig-cli/zig-out/release/sc-zig-linux-amd64 \
  supercli-zig-cli/zig-out/release/sc-zig-linux-arm64 \
  supercli-zig-cli/zig-out/release/sc-zig-darwin-amd64 \
  supercli-zig-cli/zig-out/release/sc-zig-darwin-arm64 \
  supercli-zig-cli/install.sh

# 3. Update install.sh version if needed (optional)
# The install.sh VERSION variable should match the release tag
```

### Auto-Release Workflow (Future)

An automated GitHub Actions workflow is configured at `.github/workflows/sc-zig-release.yml`:

- **Trigger**: Tags matching `v*-zig` pattern (e.g., `v0.1.0-zig`)
- **Builds**: 4 platforms (Linux/macOS, AMD64/ARM64)
- **Uploads**: 5 assets (4 binaries + install.sh)
- **Auto-updates**: install.sh version

**Current Status**: Workflow is properly configured but GitHub Actions may not trigger on the first few tag pushes after a workflow is added (known GitHub behavior). Use manual releases until auto-release stabilizes.

**Usage when working**:
```bash
# Create and push tag
git tag v0.1.1-zig
git push origin v0.1.1-zig
# GitHub Actions will handle everything automatically (when stable)
```

### Release Assets

| Asset | Platform | Architecture |
|-------|----------|--------------|
| sc-zig-linux-amd64 | Linux | x86_64 |
| sc-zig-linux-arm64 | Linux | ARM64 |
| sc-zig-darwin-amd64 | macOS | Intel |
| sc-zig-darwin-arm64 | macOS | Apple Silicon |
| install.sh | All | Installation script |

### Rollback Procedure

If a release has critical issues:

```bash
# 1. Delete the GitHub release
gh release delete v0.1.1-zig

# 2. Delete the git tag locally and remotely
git tag -d v0.1.1-zig
git push origin :refs/tags/v0.1.1-zig

# 3. Fix the issue
git add .
git commit -m "fix: critical issue"

# 4. Create fix release
git tag v0.1.2-zig
git push origin v0.1.2-zig
```

### Version Tagging Convention

- **Format**: `vX.Y.Z-zig` (e.g., `v0.1.0-zig`, `v0.1.1-zig`)
- **Pattern**: Semantic versioning with `-zig` suffix
- **Purpose**: Distinguishes Zig CLI releases from main project releases

### Documentation

See `supercli-zig-cli/docs/auto-release-plan.md` for complete release workflow documentation, including:
- Detailed workflow steps
- Edge cases and error handling
- Security considerations
- Future enhancement plans

## Codebase Exploration

When exploring or preparing context from a codebase for LLM consumption, use **yek** to serialize files efficiently.

### Quick Setup
```bash
# Install yek plugin
sc plugins install yek

# Sync skills to make yek skill available
sc skills sync

# Search for yek skill
sc skills search --query yek

# Load yek quickstart skill
sc skills teach yek:quickstart
```

### Usage
```bash
# Serialize entire repo for LLM (with token limit)
yek --tokens 128k

# JSON output for AI pipelines
yek --json --max-size 100KB

# Specific directory with glob patterns
yek "src/**/*.ts" "tests/*.rs"

# Show directory tree only
yek --tree-only
```

See `sc skills get yek` for full command reference.
