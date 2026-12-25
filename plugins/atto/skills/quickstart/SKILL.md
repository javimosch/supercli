---
name: atto
description: Use this skill when the user wants to use the atto command-line wallet for Nano (XNO).
---

# atto Plugin

atto is a tiny command-line wallet for Nano (XNO). It reads the seed from standard input, so the seed can come from a password manager instead of a file.

## Commands
- `atto self version` — Print version (`atto -v`)
- `atto _ _ new` — Generate a new seed (keep it secret)
- `atto _ _ <args>` — Passthrough to atto

`address`, `balance`, `representative` and `send` read the seed from standard input, which the passthrough does not forward, so run them with `atto` directly:

```bash
(umask 077; set -C; atto new > seed.txt)   # new seed, readable only by you; never overwrites a file
atto address < seed.txt
pass nano | atto address         # first address for a stored seed
pass nano | atto -a 1 address    # address for account index 1
pass nano | atto balance         # receives pending funds, then prints the balance
pass nano | atto send 0.1 nano_… # asks for confirmation unless -y is given
```

`balance`, `representative` and `send` talk to a Nano node (default `https://rainstorm.city/api`, changed in `cmd/atto/config.go`). Blocks are signed locally, so the seed never leaves the machine. For offline signing, see `atto-safesign` in the same repository.

## Installation
```bash
go install github.com/codesoap/atto/cmd/atto@latest
```
Prebuilt binaries for Linux, macOS, Windows and the BSDs are on the [releases page](https://github.com/codesoap/atto/releases), and Arch Linux users can install `atto` from the AUR.
