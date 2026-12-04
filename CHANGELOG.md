# Changelog

All notable changes to this project will be documented in this file.

## [1.36.1] - 2026-12-04

### Fixed

- "Plugin not found" from `plugins install` and `plugins learn` now suggests `sc plugins update`, which a
  fresh npm install needs before plugins can be installed by name.
- Usage lines, hints and missing-dependency help no longer tell you to run the old `dcli` command.

## [1.36.0] - 2026-12-03

Stability release.

### Fixed

- About 1,500 bundled commands in 470 plugins could never run: timeouts above the old 3-minute cap
  (now 1 hour), 15 plugins in an unsupported format, and several broken manifests. 19 plugins that
  couldn't be installed now can. Converted plugins mostly offer passthrough instead of named commands.
- `sc <ns> _ _ ...` dropped everything after the first flag; `--version` and `--server` after a command
  were taken by SuperCLI. A trailing `--json` or `--human` is still SuperCLI's.
- Commands that declare a `version` or `format` argument now receive it.
- Server: the clients page loads; invalid input returns 4xx; empty spec and job entries are rejected.

### Changed

- `plugins install` refuses commands that can never run.
- An unknown `plugins` subcommand now fails (exit 85) instead of showing help.

## [1.35.0] - 2026-12-01

### Security

- **Server: fixed command injection in adapter package management.** Anyone with a valid API key could
  run commands on the server host through package names or versions. Upgrade. If keys were held by
  anyone you don't trust with the host, rotate them and check the server.
- Adapter package install and uninstall now accept only npm registry packages and plain versions, run
  without a shell, and never run install scripts. Packages that need install scripts may not work.
  Pruning can only remove packages.
- Fixed stored script injection in dashboard pages.
- **Breaking: local custom adapters need approval before they run.** Review the file, then run
  `sc adapters trust <name>` (`sc adapters list` shows what's pending). Changed files, including sync
  updates, need approval again. Approval doesn't cover other files or packages an adapter loads. In
  disposable CI where you control every adapter, `SUPERCLI_TRUST_ADAPTERS=all` turns the check off.

### Fixed

- Scoped packages can be removed from the dashboard.

## [1.34.0] - 2026-12-01

### Deprecated

- **`vm2`, which runs custom JavaScript adapters, will be removed no earlier than 2027-03-01.** Adapters
  stay. The plan is to run them as separate processes inside `cell`, which SuperCLI doesn't support yet.
  Planned breaking changes: no `context.config`; sandboxed adapters need Linux x86_64, with an explicit
  unsandboxed setting elsewhere; server adapters must be enabled. See `docs/plans/retire-js-adapters.md`
  in the repository. Don't rely on `vm2` to contain untrusted code.

No runtime behaviour changes in this release.

## [1.33.0] - 2026-12-01

### Security (breaking for the SuperCLI server)

- **Fixed: in earlier versions, anyone who could reach the server could take control of it, including
  running code on it, even with public access turned off.** Upgrade, or take the server off untrusted
  networks.
- **The server now requires authentication on every route** except `/llms.txt`, the `/api` index, the
  sign-in page and static assets. Stored `public_access` and `admin_mode_enabled` settings are ignored.
  To run it open on purpose, set `SUPERCLI_SERVER_OPEN=1`.
- **It listens on 127.0.0.1 by default.** Set `SUPERCLI_HOST=0.0.0.0` to accept remote connections, and
  use HTTPS (for example through a reverse proxy) so keys don't cross the network in clear text.
- First key: set `SUPERCLI_ADMIN_KEY` (24+ characters), or read the generated `admin-key` file in the
  storage directory. Sign in to the dashboard at `/login`; create worker keys at `/api-keys`.
- Workers and the CLI need `SUPERCLI_API_KEY`. Upgrade them together with the server: older CLIs
  don't send the key on most requests.
- A reverse proxy must pass the original `Host` header, or dashboard changes are refused as cross-origin.
- If your server was reachable by people you don't trust, rotate its API keys and any secrets it could
  read, and review its adapters, commands, plugins and settings.
- API specs served from the server's own `/uploads` now require authentication. Some spec downloads
  don't send the key.

## [1.32.3] - 2026-12-01

### Security

- **Shell adapter command injection fixed.** Flag values could run commands in `shell` adapter scripts,
  including the `minipostiz-cli` commands. Upgrade if anything passes untrusted text to them. Values now
  reach scripts through environment variables, and each is a single argument. Custom shell scripts that
  mix placeholders with command substitution, here-documents, arithmetic, `[[ ]]`, `${...}`, `eval`,
  `sh -c` or `ssh` are now rejected.
- Run the SuperCLI server only on networks where you trust everyone who can reach it.

### Added

- Process adapter: `stdinArg` sends a flag's value to stdin, and `maxOutputBytes` limits captured output
  (default 50 MiB; exceeding it is an error). Node.js CLI only.

### Fixed

- Shell adapter optional sections (`{{#name}}...{{/name}}`) now work.
- A timed-out process adapter command now stops the processes it started, force-killing after 2 seconds.
- The update notice no longer suggests an older version.

## [1.32.2] - 2026-12-01

### Fixed

- **The published package works again.** 1.32.0 and 1.32.1 declared no dependencies, and 1.32.1 crashed
  on startup with `Cannot find module 'vm2'`.
- `vm2` is now loaded only when a custom adapter runs, and version 3.12.2 or later is required.
- Adapter sync rejects server-supplied names that could write outside `.supercli/adapters/`.

### Changed

- **Adapter sync no longer deletes or overwrites files it didn't write**, or synced files you edited.
  Name clashes are reported under `skipped`.
- **Action needed if you synced adapters with an earlier version:** those files aren't tracked. One that
  matches the server is adopted. Others stay on disk **and can still run**, including adapters since
  removed from the server. Review `.supercli/adapters/` and delete what you no longer want.
- The package now ships only the CLI, server and skills files. Development folders, local notes, a test
  database, marketing dumps, `supercli-machin-cli/` and local `server/uploads/` files are no longer included.

## [1.36.1] - 2026-12-04

### Added

- **posting** — TUI HTTP client plugin (#199)
- **cli-printing-press** — print-formatted file linter/formatter (#198)
- **doxx** — markdown documentation generator (#198)
- **fallow** — file watcher/auto-command runner (#198)
- **gws** — git workspace manager (#198)
- **open-claw-skills** — 4,957 bundled OpenClaw skills
- **last** — login history display
- **git-stash** — git stash management
- **gh-pr** — GitHub Pull Request management via gh CLI
- **vmstat** — virtual memory and system statistics
- **visudo** — safe sudoers file editing
- **networkctl** — systemd networking subsystem control
- **loginctl** — systemd login manager control
- **skim** + **mods** — fuzzy finding and AI-assisted CLI
- **charm** + **watchman** — Charm ecosystem and file watcher (#176)
- **proto** + **scarb** — polyglot toolchain manager + Cairo toolchain (#175)
- **op** + **talisman** — 1Password CLI + secrets scanner (#174)
- **at** + **crontab** — job scheduling plugins (#173)
- **gunicorn** + **localstack** — WSGI server + local cloud emulator (#172)
- **tqdm** + **uvicorn** — progress bars + ASGI server (#171)
- **sha512sum** + **touch** — file hashing and timestamp tools (#170)
- **readelf** + **scriptreplay** — ELF analysis and terminal recorder (#169)
- **apropos** + **whatis** — man page search tools (#168)
