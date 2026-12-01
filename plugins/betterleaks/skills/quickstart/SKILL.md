---
name: betterleaks
description: Use this skill when the user wants to scan files or directories for leaked secrets.
---

# betterleaks Plugin

Find leaked secrets in files and directories, with redacted JSON findings

## Commands

- `betterleaks self version` - Print betterleaks version
- `betterleaks secrets scan` - Scan a path for secrets (redacted). Findings exit 0; skipped paths fail
- `betterleaks _ _` - raw CLI; the checks described below do not apply

## Installation

Steps are for Linux x86_64, pinned to v1.10.1.

```bash
curl -fsSLO https://github.com/betterleaks/betterleaks/releases/download/v1.10.1/betterleaks_1.10.1_linux_x64.tar.gz
curl -fsSLO https://github.com/betterleaks/betterleaks/releases/download/v1.10.1/checksums.txt
sha256sum -c --ignore-missing checksums.txt
tar xzf betterleaks_1.10.1_linux_x64.tar.gz betterleaks
install -m 755 betterleaks ~/.local/bin/betterleaks
```

## Examples

```bash
sc betterleaks secrets scan --target ./src --json
```

## Notes

- An empty list means no findings. The command exits 0 either way, so read the output.
- `secrets scan` passes `--redact`. Passthrough does not, and can print secrets.
- Raw v1.10.1 returns `[]` and exit 0 for a nonexistent path; the named command rejects that.
- The `--validation` flag contacts live services with found secrets. The named command does not pass it.
