---
name: grant
description: Use this skill when the user wants to list or check the licenses of dependencies.
---

# grant Plugin

List and check dependency licenses in local directories and SBOM files, with JSON output

## Commands

- `grant self version` - Print grant version
- `grant license list` - List licenses found in a local path
- `grant license check` - Check licenses against policy. Non-compliance exits 0: read the status
- `grant _ _` - raw CLI; the checks described below do not apply

## Installation

Steps are for Linux x86_64, pinned to v0.8.0.

```bash
curl -fsSLO https://github.com/anchore/grant/releases/download/v0.8.0/grant_0.8.0_linux_amd64.tar.gz
curl -fsSLO https://github.com/anchore/grant/releases/download/v0.8.0/grant_0.8.0_checksums.txt
sha256sum -c --ignore-missing grant_0.8.0_checksums.txt
tar xzf grant_0.8.0_linux_amd64.tar.gz grant
install -m 755 grant ~/.local/bin/grant
```

## Examples

```bash
sc grant license list --target ./my-app --json
sc grant license check --target ./sbom.spdx.json --json
```

## Notes

- `license check` exits 0 for noncompliant results: read `run.targets[].evaluation.status`.
- Raw v0.8.0 reports `compliant` with 0 packages for an empty directory or nonexistent path; the named commands reject both.
- Named commands take local paths only. Container images need passthrough and were not tested.
