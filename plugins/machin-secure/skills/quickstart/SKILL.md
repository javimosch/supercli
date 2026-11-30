---
name: machin-secure
description: Use this skill when the user wants to scan source code for security issues.
---

# machin-secure Plugin

Regex-based security scanner for source code with JSON Lines findings, triaged by your own agent

## Commands

- `machin-secure self help` - Command catalog (JSON)
- `machin-secure self guide` - Show the guide
- `machin-secure code scan` - Scan a path; one JSON finding per line
- `machin-secure code summary` - Scan a path and return severity counts
- `machin-secure _ _` - Passthrough to the secure CLI (pass --rules yourself; exit 2 means findings)

## Installation (Linux x86_64)

```bash
gh release download -R javimosch/machin-secure v2.6.0 -p "*linux-amd64.tar.gz" -p SHA256SUMS.txt
sha256sum -c --ignore-missing SHA256SUMS.txt
tar xzf machin-secure-v2.6.0-linux-amd64.tar.gz
mkdir -p ~/.local/bin ~/.local/share/machin-secure
install -m 755 machin-secure/secure ~/.local/bin/secure
cp machin-secure/rules.json ~/.local/share/machin-secure/rules.json
```

## Examples

```bash
sc machin-secure code summary --target ./src --json
sc machin-secure code scan --target ./src --json
```

## Notes

- Rules are read from `~/.local/share/machin-secure/rules.json`; override with `MACHIN_SECURE_RULES`.
- `code scan` and `code summary` treat exit 2 (findings) as success.
- Findings are pattern matches: review each one.
- Anonymous usage telemetry (verb, version, os/arch, failure). Disable with `DO_NOT_TRACK=1` or `secure telemetry --off`.
