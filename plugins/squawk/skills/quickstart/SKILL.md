---
name: squawk
description: Use this skill when the user wants to lint a Postgres migration or SQL file.
---

# squawk Plugin

Lint Postgres migrations and SQL for unsafe changes, with JSON findings

## Commands

- `squawk self version` - Print squawk version
- `squawk sql lint` - Lint a SQL file. Findings (including syntax errors) exit 0
- `squawk _ _` - raw CLI; the checks described below do not apply

## Installation

Steps are for Linux x86_64, pinned to v2.74.0.

```bash
curl -fsSLO https://github.com/sbdchd/squawk/releases/download/v2.74.0/squawk-linux-x64
echo "62e2df12169cfdc77bb5f151261cdce419db9b72c49816d6fbcc421314bf1083  squawk-linux-x64" | sha256sum -c -
install -m 755 squawk-linux-x64 ~/.local/bin/squawk
```

## Examples

```bash
sc squawk sql lint --file ./migrations/002.sql --json
```

## Notes

- Exit 0 does not mean the SQL is safe: read the findings, including `level: Error`.
- For CI gating, call `squawk` directly.
