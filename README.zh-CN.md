# OpenCode We Need 插件

[English](README.md) | **简体中文**

把 **DSH We Need 插件** 移植到 OpenCode V2。它会在 DeepSeek Flash 任务前注入一段简短的 “We Need” 思考种子，并让工具步骤的计划保持在生成位置附近。

> **这不是原版 DSH 插件。** 原项目是 DeepSeek Harness（DSH）宿主插件，无法直接加载到 OpenCode。本仓库使用 OpenCode V2 的 `session.hook("context")` / `session.hook("compaction")` 重写了核心机制。
>
> 原项目：[Lichadai/dsh-we-need-plugin](https://github.com/Lichadai/dsh-we-need-plugin) · MIT
>
> `seed.txt` 来自原项目，见 [NOTICE.md](NOTICE.md)。

## 功能

- 在新用户任务前注入 assistant seed（默认只写 reasoning 通道）。
- 在最近一条 tool-call assistant 的 reasoning 末尾追加简短的续接 anchor。
- 为压缩摘要请求追加 We Need 风格要求。
- 追加系统级行为规则，但只作用于内部思考；可见状态消息保持正常行文。
- 按模型 id 匹配：必须同时包含 `deepseek` 和 `flash`。
- 只改写出站请求；不修改 tools、采样参数或会话历史。

效果是概率性引导，不是硬开关。

## 要求

- OpenCode V2，已在 `v2.4.6` 验证。
- 模型 id 同时包含 `deepseek` 和 `flash`。
- 无 npm 依赖。插件只使用 Node 内置模块和运行时提供的 `@opencode/plugin`。

## 安装

### 方式 A：克隆到全局配置目录

```bash
git clone https://github.com/TeasOfficial/opencode-weneed-plugin.git \
  ~/.config/opencode/weneed-plugin
```

### 方式 B：Release 压缩包

```bash
mkdir -p ~/.config/opencode
curl -L -o /tmp/weneed-plugin.tar.gz \
  https://github.com/TeasOfficial/opencode-weneed-plugin/releases/latest/download/weneed-plugin.tar.gz
tar -xzf /tmp/weneed-plugin.tar.gz -C ~/.config/opencode
```

两种方式都会得到：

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

不要把目录同时放到 `~/.config/opencode/plugins/` 再在配置里引用；该目录会被自动发现，导致 `Duplicate plugin ID: weneed`。

## 配置

在全局 `~/.config/opencode/opencode.jsonc` 中添加一项：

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

把 `/home/opencode/...` 替换成真实绝对路径（`realpath ~/.config/opencode/weneed-plugin`）。OpenCode 会热加载配置，通常不需要重启。

## 验证

```bash
opencode api get /api/plugin
```

`weneed` 条目应为 `active`：

```json
{
  "id": "weneed",
  "source": { "type": "local", "path": "/home/opencode/.config/opencode/weneed-plugin" },
  "features": { "server": true },
  "state": { "status": "active" }
}
```

可选审计日志：在 `options` 中加入 `"debugLog": "/tmp/weneed.log"`，新建会话后查看：

```bash
tail -f /tmp/weneed.log
```

预期会出现 `context ... task`、`context ... tool` 和 `compaction ... injected`。

## 选项

| 选项 | 默认值 | 说明 |
|---|---|---|
| `enabled` | `true` | 设为 `false` 可在不删除文件的情况下关闭 |
| `targetRules` | `[["deepseek","flash"]]` | 每组中的每个词都必须出现在模型 id 中 |
| `seedOrientation` | `"example"` | `example` 把 seed 包成风格示例；`off` 注入原始 seed |
| `seedChannels` | `"reasoning"` | 只写 `reasoning`；`both` 同时写可见 content（更容易被复读） |
| `systemRegister` | `true` | 向 system 追加行为规则；规则只作用于内部思考 |
| `toolStepReasoning` | `"anchor"` | `off` / `anchor` / `anchor-seed` |
| `contentFill` | `false` | `true` 或 `"task"` 会填充空的可见 assistant content |
| `debugLog` | 未设置 | 文件路径；每次请求追加一行注入审计记录 |

建议在服务器上保持默认值。只有在确认上游中转会丢弃 `reasoning_content` 或清空 content 时，才启用 `contentFill` 或 `anchor-seed`。

## 与原版 DSH 的差异

| 能力 | 本移植版 |
|---|---|
| 新任务前 assistant seed | 支持 |
| 工具步 reasoning anchor | 支持；默认短 anchor |
| 工具步完整 seed 重注入 | 支持，通过 `toolStepReasoning: "anchor-seed"` |
| content 填充 | 支持，默认关闭 |
| 压缩语态 | 支持 |
| 系统级规则 | 支持 |
| `seedOrientation: "full"`（todo / 上下文占用） | 未移植；按 `example` 处理 |
| Team Agent 工具描述提示 | 未移植 |
| `toolResultSeed` / `toolDescriptionSeed` | 未移植 |

## 文档

- [DEPLOY.md](DEPLOY.md) — 服务器部署、验证、排错、系统级安装、升级/回滚。

## 许可证

MIT。见 [LICENSE](LICENSE) 和 [NOTICE.md](NOTICE.md)。
