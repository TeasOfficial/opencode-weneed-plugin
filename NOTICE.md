# Attribution

This repository is an OpenCode V2 port of the **DSH We Need Plugin**.

- Original project: https://github.com/Lichadai/dsh-we-need-plugin
- Original copyright: Copyright (c) 2026 DSH We Need Plugin contributors
- Original license: MIT

The original plugin targets DeepSeek Harness (DSH) host APIs (`llm/stream`, `ctx.llm.prepareCall`, DSH message fields). This repository does not bundle or run the DSH adapter. The OpenCode hook implementation (`index.js`, `weneed.js`) is a rewrite for OpenCode V2.

`seed.txt` is taken from the original project and is injected as reasoning-style guidance. It is not a hidden system prompt and does not modify tools or sampling settings.

If you redistribute this port, keep this notice and the original project link.
