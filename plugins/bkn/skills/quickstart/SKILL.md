---
name: bkn
description: Use this skill when the user wants to store documents or settings, or run a small backend with bkn.
---

# bkn Plugin

Single-binary backend core over SQLite: documents, key-value, auth, files, events and cron from the CLI

## Commands

- `bkn self version` - Print bkn version
- `bkn self help` - Command catalog (JSON)
- `bkn store collections` - List collections
- `bkn store create` - Create a collection (ns/name)
- `bkn store put` - Write a document
- `bkn store find` - Find a document by predicate
- `bkn store list` - List documents
- `bkn kv get` - Read a setting
- `bkn kv set` - Write a setting
- `bkn _ _` - Passthrough to bkn CLI (includes delete, serve and script commands)

## Installation (Linux x86_64)

```bash
curl -fsSLO https://github.com/javimosch/bkn/releases/latest/download/bkn
curl -fsSLO https://github.com/javimosch/bkn/releases/latest/download/bkn.sha256
sha256sum -c bkn.sha256
mkdir -p ~/.local/bin && install -m 755 bkn ~/.local/bin/bkn
```

## Examples

```bash
sc bkn store create myapp/users --json
sc bkn store put myapp/users --data '{"name":"Ada"}' --json
sc bkn store list myapp/users --json
```

## Notes

- Do not put secrets on the command line. See `bkn guide` for encrypted values and `--password-stdin`.
- Run `bkn help-json` for the full catalog.
