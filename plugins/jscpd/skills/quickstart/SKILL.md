---
name: jscpd
description: Use this skill when the user wants to find duplicated or copy-pasted code.
---

# jscpd Plugin

Detect copy-pasted code across many languages, with a JSON duplication report

## Commands

- `jscpd self version` - Print jscpd version
- `jscpd code duplicates` - Return the JSON duplication report for a path. Fails if no files were analyzed
- `jscpd _ _` - raw CLI; the checks described below do not apply

## Installation

Steps are for Linux x86_64, pinned to v5.4.3.

```bash
curl -fsSLO https://github.com/kucherenko/jscpd/releases/download/v5.4.3/jscpd-linux-x64-musl.tar.gz
echo "291452d6005e3fa17b531552bf76f87ff85bc4ae31533e0c17a7997f84079868  jscpd-linux-x64-musl.tar.gz" | sha256sum -c -
tar xzf jscpd-linux-x64-musl.tar.gz jscpd
install -m 755 jscpd ~/.local/bin/jscpd
```

## Examples

```bash
sc jscpd code duplicates --target ./src --json
```

## Notes

- See `statistics.total` and `duplicates`.
- The report goes to a temporary directory that is removed afterwards.
- A `.jscpd.json` config can change results.
- Some semantic options download an embedding model; the named command does not pass them.
