---
name: memgraph
description: Use this skill when the user wants to store or recall agent memories, or find skills for a task.
---

# memgraph Plugin

Durable memory and skill graph for AI agents: save, recall and read memories, and recommend skills for a task

## Commands

- `memgraph self version` - Print memgraph version
- `memgraph self guide` - Show the embedded guide
- `memgraph memory recall` - Search memories (JSON)
- `memgraph memory read` - Read a memory or section by id[/slug]
- `memgraph memory list` - List memories (JSON)
- `memgraph memory save` - Save a memory (writes to the store)
- `memgraph skill recommend` - Rank skills for a task (JSON)
- `memgraph _ _` - passthrough to the CLI

## Installation (Linux x86_64)

```bash
curl -fsSLO https://github.com/javimosch/memgraph/releases/latest/download/memgraph
curl -fsSLO https://github.com/javimosch/memgraph/releases/latest/download/memgraph.sha256
sha256sum -c memgraph.sha256
mkdir -p ~/.local/bin && install -m 755 memgraph ~/.local/bin/memgraph
```

## Examples

```bash
memgraph init
sc memgraph memory save --text "Deploys run from CI" --type project
sc memgraph memory recall --query deploys --json
sc memgraph skill recommend --task "write release notes" --json
```

## Notes

- `memory save` passes `-y` so it does not prompt.
- `skill recommend` needs an index: run `memgraph graph-from-dir <dir>` first.
- Delete and other write commands are only reachable through passthrough.
