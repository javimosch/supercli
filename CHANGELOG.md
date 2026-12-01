# Changelog

All notable changes to this project will be documented in this file.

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

## [Unreleased]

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
