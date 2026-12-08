# OpenCode We Need Plugin

**English** | [简体中文](README.zh-CN.md)

OpenCode V2 port of the **DSH We Need Plugin**. It injects a short "We Need" reasoning seed before DeepSeek Flash tasks and keeps tool-step plans close to the generation point.

> **This is not the original DSH plugin.** The original project is a DeepSeek Harness (DSH) host plugin and cannot be loaded by OpenCode. This repository rewrites the core mechanism with OpenCode V2's `session.hook("context")` / `session.hook("compaction")`.
>
> Original project: [Lichadai/dsh-we-need-plugin](https://github.com/Lichadai/dsh-we-need-plugin) · MIT
>
> The `seed.txt` is taken from the original project. See [NOTICE.md](NOTICE.md).

## Features

- Injects an assistant seed before a new user task (reasoning channel by default).
- Appends a short continuation anchor to the latest tool-call assistant's reasoning.
- Adds a We Need style requirement to compaction summary requests.
- Adds a system-level behavior rule scoped to internal reasoning; visible status messages stay in normal prose.
- Matches models by id: both `deepseek` and `flash` must appear.
- Changes only the outgoing request; tools, sampling settings, and session history are untouched.

The effect is probabilistic guidance, not a hard switch.

## Requirements

- OpenCode V2, tested with `v2.4.6`.
- A model whose id contains both `deepseek` and `flash`.
- No npm dependencies. The plugin uses Node built-ins and the runtime-provided `@opencode/plugin`.

## Install

### Option A: clone into the global config directory

```bash
git clone https://github.com/TeasOfficial/opencode-weneed-plugin.git \
  ~/.config/opencode/weneed-plugin
```

### Option B: release tarball

```bash
mkdir -p ~/.config/opencode
curl -L -o /tmp/weneed-plugin.tar.gz \
  https://github.com/TeasOfficial/opencode-weneed-plugin/releases/latest/download/weneed-plugin.tar.gz
tar -xzf /tmp/weneed-plugin.tar.gz -C ~/.config/opencode
```

Both options result in:

```text
~/.config/opencode/weneed-plugin/
├── index.js
├── weneed.js
├── seed.txt
├── package.json
├── README.md
├── NOTICE.md
└── LICENSE
```

Do **not** also place the directory under `~/.config/opencode/plugins/` while referencing it in config; that directory is auto-discovered and causes `Duplicate plugin ID: weneed`.

## Configure

Add one entry to the global `~/.config/opencode/opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "/home/opencode/.config/opencode/weneed-plugin",
      "options": {
        "targetRules": [["deepseek", "flash"]],
        "seedOrientation": "example",
        "seedChannels": "reasoning",
        "systemRegister": true,
        "toolStepReasoning": "anchor",
        "contentFill": false
      }
    }
  ]
}
```

Replace `/home/opencode/...` with the real absolute path (`realpath ~/.config/opencode/weneed-plugin`). OpenCode reloads config live; no restart is normally needed.

## Verify

```bash
opencode api get /api/plugin
```

The `weneed` entry should be `active`:

```json
{
  "id": "weneed",
  "source": { "type": "local", "path": "/home/opencode/.config/opencode/weneed-plugin" },
  "features": { "server": true },
  "state": { "status": "active" }
}
```

Optional audit log: add `"debugLog": "/tmp/weneed.log"` to `options`, start a new session, and check:

```bash
tail -f /tmp/weneed.log
```

Expected lines include `context ... task`, `context ... tool`, and `compaction ... injected`.

## Options

| Option | Default | Meaning |
|---|---|---|
| `enabled` | `true` | Set `false` to disable without deleting files |
| `targetRules` | `[["deepseek","flash"]]` | Every word in a group must appear in the model id |
| `seedOrientation` | `"example"` | `example` frames seed as a style example; `off` injects raw seed |
| `seedChannels` | `"reasoning"` | `reasoning` only; `both` also writes visible content (easier to echo) |
| `systemRegister` | `true` | Append the behavior rule to system instructions; the rule applies only to internal reasoning |
| `toolStepReasoning` | `"anchor"` | `off` / `anchor` / `anchor-seed` |
| `contentFill` | `false` | `true` or `"task"` fills empty visible assistant content |
| `debugLog` | unset | File path for a one-line injection audit per request |

Keep the defaults on a server. Enable `contentFill` or `anchor-seed` only when an upstream relay drops `reasoning_content` or clears content.

## Differences from the DSH original

| Capability | This port |
|---|---|
| Assistant seed before a new task | Yes |
| Tool-step reasoning anchor | Yes; short anchor by default |
| Full seed re-injection on tool steps | Yes, via `toolStepReasoning: "anchor-seed"` |
| Content filling | Yes, off by default |
| Compaction register | Yes |
| System-level rule | Yes |
| `seedOrientation: "full"` (todos / context usage) | Not ported; treated as `example` |
| Team Agent tool description hints | Not ported |
| `toolResultSeed` / `toolDescriptionSeed` | Not ported |

## Documentation

- [DEPLOY.md](DEPLOY.md) — server deployment, verification, troubleshooting, system-wide install, upgrade/rollback.

## License

MIT. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md) for attribution.
