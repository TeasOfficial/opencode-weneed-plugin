# Changelog

## 0.1.3

- Scope the system-level We Need register to internal reasoning.
- Require visible assistant messages, progress updates, tool preambles, and final answers to use normal prose instead of the We Need register.
- Reinforce the reasoning-only boundary in the seed continuation and tool-step anchor.

## 0.1.2

- Do not insert the task seed before application notices delivered in the user role (tool catalog updates, background results, system updates); anchor the previous tool step instead.
- Reduces the chance of the model echoing the seed as its visible reply.

## 0.1.1

- Fix release checksum packaging: `SHA256SUMS` now covers the release tarball.
- Documentation uses the `releases/latest/download` URL so it survives version bumps.

## 0.1.0

- Initial OpenCode V2 port of the DSH We Need plugin.
- `session.hook("context")`: seed before a new task; anchor for tool-step continuations.
- `session.hook("compaction")`: We Need style requirement for checkpoint summaries.
- System-level behavior rule and optional `debugLog` audit.
- Defaults tuned for OpenCode: reasoning-only seed, short tool-step anchor, content fill off.
