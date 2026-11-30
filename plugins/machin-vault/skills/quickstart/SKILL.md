---
name: machin-vault
description: Use this skill when the user wants to back up, list or restore data with machin-vault.
---

# machin-vault Plugin

Self-hosted backups for files and databases with a JSON CLI. WARNING: v0.3.0 can silently skip changes in directory targets

## Commands

- `machin-vault self help` - Command catalog and version (JSON)
- `machin-vault self guide` - Show the operator manual
- `machin-vault backup list` - List targets and versions
- `machin-vault backup run` - Back up one target, or all. See directory-target warning
- `machin-vault backup unpack` - Decrypt and decompress the latest version into a directory
- `machin-vault backup restore` - DESTRUCTIVE: restore over live data; needs --yes. Only when a human asks
- `machin-vault _ _` - Passthrough to machin-vault CLI (includes destructive restore)

## Installation (Linux x86_64)

```bash
curl -fsSLO https://github.com/javimosch/machin-vault/releases/latest/download/machin-vault-linux-x86_64
mkdir -p ~/.local/bin && install -m 755 machin-vault-linux-x86_64 ~/.local/bin/machin-vault
```

## Examples

```bash
sc machin-vault backup list --config ./vault.json --json
sc machin-vault backup run mydb --config ./vault.json --json

# vault.json file target
# {"store":"/var/lib/machin-vault","targets":[{"name":"notes","kind":"file","source":"/srv/notes.txt"}]}
```

## Notes

- **Data-loss risk (seen in v0.3.0):** with `kind: file` pointing at a directory, a backup after changes returned `skipped: unchanged` and the store kept the old content. The reported sha was that of empty input. `unpack` of that target also failed. Archive the directory with a `custom` target instead, and test a restore.
- A single-file source picked up changes in testing. Database kinds were not tested.
- Telemetry: disable with `DO_NOT_TRACK=1` or `MACHIN_VAULT_TELEMETRY=0`.
