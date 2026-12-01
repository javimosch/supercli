---
name: guarddog
description: Use this skill when the user wants to vet an npm or PyPI package before using it.
---

# guarddog Plugin

Check npm and PyPI packages for signs of malicious code, with JSON results

## Commands

- `guarddog self version` - Print guarddog version
- `guarddog pypi scan` - Scan a PyPI package or local source. Fails if guarddog reports errors
- `guarddog npm scan` - Scan an npm package or local source. Fails if guarddog reports errors
- `guarddog _ _` - raw CLI; the checks described below do not apply

## Installation

Needs Python and pipx; pinned to 3.2.0. Registry scans need network access.

```bash
pipx install guarddog==3.2.0
```

## Examples

```bash
sc guarddog npm scan --target left-pad --json
sc guarddog pypi scan --target ./my-package --json
```

## Notes

- Exit 0 does not mean safe: read `issues`, `risks` and `results`.
- Raw guarddog exits 0 on a failed download with `issues: 0`; the named commands fail instead.
- In testing, a reference-data request got HTTP 429 and scans still completed with empty `errors`. Some checks may be weaker then, and the named commands cannot detect it.
