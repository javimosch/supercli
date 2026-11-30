---
name: skleaks
description: Use this skill when the user wants to check agent skill folders for leaked secrets.
---

# skleaks Plugin

Offline scanner for secrets leaked in agent skill folders, with JSON reports

## Commands

- `skleaks self version` - Print skleaks version
- `skleaks skills scan` - Scan skill folders; findings do not fail the command (--fail-on never)
- `skleaks skills roots` - Show which folders would be scanned
- `skleaks rules list` - List detection rules
- `skleaks _ _` - passthrough to the CLI

## Installation (Linux x86_64)

```bash
curl -fsSLO https://github.com/javimosch/skleaks/releases/latest/download/skleaks-linux-x86_64
curl -fsSLO https://github.com/javimosch/skleaks/releases/latest/download/skleaks-linux-x86_64.sha256
sha256sum -c skleaks-linux-x86_64.sha256
mkdir -p ~/.local/bin && install -m 755 skleaks-linux-x86_64 ~/.local/bin/skleaks
```

## Examples

```bash
sc skleaks skills roots --json
sc skleaks skills scan --path ~/.agents/skills --json

# CI gate: exit 92 when findings reach the threshold
skleaks scan --fail-on high
```

## Notes

- `skills scan` exits 0 even with findings, so read `summary` and `findings`. Also check `complete`.
- To gate CI, call `skleaks` directly as shown above.
