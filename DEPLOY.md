# OpenCode We Need 插件 · 服务器部署文档

版本：`0.1.3`
仓库：https://github.com/TeasOfficial/opencode-weneed-plugin  
目标：OpenCode V2（已在 `v2.4.6` 验证）  
插件类型：OpenCode **server part**（无 TUI/GUI 部分）  
原始项目：[Lichadai/dsh-we-need-plugin](https://github.com/Lichadai/dsh-we-need-plugin)（MIT）

> 这不是原 DSH 插件，而是用 OpenCode V2 的 `session.hook("context")` / `session.hook("compaction")` 重写的移植版。原 DSH 插件依赖 DSH 宿主 API，不能直接装入 OpenCode。

---

## 1. 交付物

仓库根目录就是插件包：

```text
opencode-weneed-plugin/
├── DEPLOY.md                 # 本文档
├── README.md                 # 项目说明
├── NOTICE.md                 # 来源与归属
├── CHANGELOG.md
├── LICENSE                   # MIT
├── package.json
├── index.js                  # OpenCode 插件入口
├── weneed.js                 # 纯消息处理逻辑
└── seed.txt                  # 从原仓库引入的 seed
```

发布页额外提供：

```text
weneed-plugin.tar.gz          # 解压后为 weneed-plugin/
SHA256SUMS                    # 发布资产校验和
```

插件不依赖任何 npm 包，不需要在服务器上执行 `npm install`。它只使用 Node 内置模块和 OpenCode 运行时提供的 `@opencode/plugin`。

---

## 2. 适用范围与行为

- 只对 **模型 id 同时包含 `deepseek` 和 `flash`** 的请求生效（大小写不敏感）。
- 只改写出站请求，不修改 tools、采样参数、会话历史或数据库。
- 新任务：在最后一条 user 消息前插入一条 assistant seed（默认只写 reasoning 通道）。
- 工具步：在最近一条 tool-call assistant 的 reasoning 末尾追加短 anchor（默认不重复整段 seed）。
- 压缩：给压缩请求追加 We Need 语态规则。
- 系统级：给 system 追加一条行为规则。
- 效果是**概率性引导**，不是硬开关。

---

## 3. 前置检查

在目标服务器上，用**运行 OpenCode 服务的同一个用户**执行：

```bash
opencode --version
opencode service status
whoami
```

要求：

- OpenCode 为 V2，建议 `>= 2.4.6`（更低版本可能没有 `session.hook`）。
- 服务正常；`opencode service status` 应返回一个 `http://127.0.0.1:...` 地址。
- 知道实际配置文件位置：
  - 设置了 `XDG_CONFIG_HOME`：`$XDG_CONFIG_HOME/opencode/opencode.jsonc`
  - 否则：`~/.config/opencode/opencode.jsonc`
- 如果是多用户机器、要给所有用户生效，使用系统级目录（见第 8 节）。

其他平台：

- Windows 服务端：配置在 `%USERPROFILE%\.config\opencode\opencode.jsonc`，插件路径用 `C:/...`，其余步骤相同。
- macOS：全局配置同样是 `~/.config/opencode/opencode.jsonc`。

---

## 4. 单用户安装（推荐）

### 4.1 安装插件目录

方式 A：从 GitHub 克隆（推荐）

```bash
mkdir -p ~/.config/opencode
git clone https://github.com/TeasOfficial/opencode-weneed-plugin.git \
  ~/.config/opencode/weneed-plugin
```

方式 B：使用 Release 包

```bash
mkdir -p ~/.config/opencode
curl -L -o /tmp/weneed-plugin.tar.gz \
  https://github.com/TeasOfficial/opencode-weneed-plugin/releases/latest/download/weneed-plugin.tar.gz
tar -xzf /tmp/weneed-plugin.tar.gz -C ~/.config/opencode
ls -l ~/.config/opencode/weneed-plugin
```

应看到 `index.js`、`weneed.js`、`seed.txt`、`package.json`、`README.md`、`NOTICE.md`、`LICENSE`。

权限要求：运行 OpenCode 的用户对该目录可读。不需要可执行位。

```bash
chmod -R a+rX ~/.config/opencode/weneed-plugin
```

### 4.2 记录绝对路径

```bash
realpath ~/.config/opencode/weneed-plugin
```

后面的配置里使用这个绝对路径。示例假设服务用户是 `opencode`：

```text
/home/opencode/.config/opencode/weneed-plugin
```

### 4.3 修改全局配置

编辑 `~/.config/opencode/opencode.jsonc`，在 `plugins` 数组中追加一项。已有其他插件时，**不要覆盖**原数组。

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

要点：

- `package` 用绝对路径，或使用相对于配置目录的 `"./weneed-plugin"`。
- 如果配置文件是 `.json` 而不是 `.jsonc`，不要写注释。
- **不要把插件放到 `~/.config/opencode/plugins/` 再在配置里引用**。实测全局 `plugins/` 也会被自动发现，造成 `Duplicate plugin ID: weneed`。本方案把插件放在 `~/.config/opencode/weneed-plugin`，只通过配置引用一次。

### 4.4 生效

正常情况下保存配置后会自动热加载，不需要重启。

如果 `opencode api get /api/plugin` 里看不到插件，或状态为 `failed`，再执行：

```bash
opencode service restart
```

注意：`service restart` 会重启共享后台服务，正在运行的会话可能被打断。不是配置变更的常规步骤。

---

## 5. 验证

### 5.1 插件是否加载

```bash
opencode api get /api/plugin
```

过滤出 `weneed`：

```bash
opencode api get /api/plugin | python3 -c '
import json, sys
data = json.load(sys.stdin)["data"]
print([p for p in data if p["id"] == "weneed"])
'
```

期望：

```json
[{
  "id": "weneed",
  "source": {"type": "local", "path": "/home/opencode/.config/opencode/weneed-plugin"},
  "features": {"server": true},
  "state": {"status": "active"}
}]
```

只要出现两个同名 `weneed`，就是重复加载，必须删掉其中一个来源。

### 5.2 查看日志

日志默认位置：

```bash
~/.local/share/opencode/log/opencode.log
```

如果设置了 `XDG_DATA_HOME`，则是：

```bash
$XDG_DATA_HOME/opencode/log/opencode.log
```

检查加载与错误：

```bash
grep -i weneed ~/.local/share/opencode/log/opencode.log | tail -n 50
```

应能看到 `loading plugin ... weneed-plugin/index.js`，且没有 `failed`、`Cannot find`、`Duplicate plugin ID`。

### 5.3 确认实际注入（可选但推荐）

在配置的 `options` 中临时加入：

```jsonc
"debugLog": "/tmp/weneed.log"
```

重启会话后执行一次带工具调用的任务，然后：

```bash
tail -f /tmp/weneed.log
```

正常会出现类似：

```text
2026-12-09T... context opencode-go/deepseek-v4.1-flash task
2026-12-09T... context opencode-go/deepseek-v4.1-flash tool
2026-12-09T... compaction opencode-go/deepseek-v4.1-flash injected
```

含义：

- `task`：新任务前插入了 seed。
- `tool`：工具步追加了 anchor。
- `injected` / `skipped`：压缩请求是否追加了语态规则。

验证完请删除 `debugLog`，或改为可轮转的路径，避免长期增长。

### 5.4 功能验证

新建一个会话，选择模型 id 包含 `deepseek` 和 `flash` 的模型，发一个需要多步工具调用的任务。观察计划是否更连续、是否更少反复读文件。

不要用单次输出判断成败：该插件本身声明是概率性增强。先确认 5.3 的审计日志有 `task` / `tool`，再评估效果。

---

## 6. 配置项

| 选项 | 默认 | 说明 |
|---|---|---|
| `enabled` | `true` | `false` 可快速关闭，不必删目录 |
| `targetRules` | `[["deepseek","flash"]]` | 每组词必须全部出现在模型 id 中；可加多组 |
| `seedOrientation` | `"example"` | `example` 用 `【…】` 包成风格示例；`off` 注入 raw seed |
| `seedChannels` | `"reasoning"` | 只写思考通道；`both` 同时写 content + reasoning，容易被复读 |
| `systemRegister` | `true` | 追加系统级行为规则；规则只作用于内部思考，不作用于可见状态消息 |
| `toolStepReasoning` | `"anchor"` | `off` / `anchor` / `anchor-seed`；`anchor-seed` 更容易复读 |
| `contentFill` | `false` | `true` 或 `"task"` 才填充空 content；仅在中转会清空 content 时需要 |
| `debugLog` | 未设置 | 文件路径；每次注入追加一行审计记录 |
| `seedFile` | 同目录 `seed.txt` | 当前未实现自定义路径，直接替换文件 |

建议服务器上保持默认组合。只有在确认上游中转会丢弃 `reasoning_content` 或清空 content 时，才逐项打开更激进的选项。

---

## 7. 排错

| 现象 | 原因 | 处理 |
|---|---|---|
| `Duplicate plugin ID: weneed` | 自动发现目录 + 显式配置各加载一次 | 只保留一个来源；把插件移出 `plugins/` 目录，或删掉配置项 |
| `state.status = failed` | 路径错、`seed.txt` 缺失、语法错、版本不兼容 | 看 API 返回的 `error` 和日志 |
| `Cannot find package '@opencode/plugin'` | OpenCode 版本过旧或不是 V2 | 升级到 V2，建议 `>= 2.4.6` |
| 日志里没有 `weneed` | 没加载，或模型不匹配 | 先查 `/api/plugin`，再查模型 id |
| 插件 active 但无效果 | 模型 id 不含 `deepseek` + `flash`；或模型不重放 reasoning | 查实际模型 id；必要时改用 AGENTS.md 方案 |
| 启动报 `seed.txt is empty` 或 seed 乱码 | 文件为空、编码不是 UTF-8、被编辑器改写 | 用 UTF-8 重新保存 `seed.txt`，不要留空；代码会去掉 BOM |
| 回复里出现 seed 原文 | `seedChannels: "both"` 或 `contentFill` / `anchor-seed` 打开 | 改回 `reasoning` / `false` / `anchor` |
| 配置改了没反应 | 服务未 reload | `opencode service restart`（会打断会话） |
| 权限错误 | 服务用户读不到插件目录 | `chmod -R a+rX`，确认属主 |

---

## 8. 系统级安装（多用户）

如果服务器上多个用户各自运行 OpenCode，而希望统一生效，使用系统配置目录：

| 平台 | 系统目录 |
|---|---|
| Linux | `/etc/opencode` |
| macOS | `/Library/Application Support/opencode` |
| Windows | `%ProgramData%\opencode` |

Linux 示例：

```bash
sudo mkdir -p /etc/opencode
sudo tar -xzf weneed-plugin.tar.gz -C /etc/opencode
sudo chmod -R a+rX /etc/opencode/weneed-plugin
```

在 `/etc/opencode/opencode.json` 中：

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    {
      "package": "/etc/opencode/weneed-plugin",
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

同样不要把插件放到 `/etc/opencode/plugins/` 再重复引用，否则会 `Duplicate plugin ID`。系统配置优先级最高，部署前确认不会覆盖现有策略。

---

## 9. 升级、回滚、卸载

### 升级

保留旧目录作为回滚点：

```bash
mv ~/.config/opencode/weneed-plugin ~/.config/opencode/weneed-plugin.bak
```

方式 A：重新克隆

```bash
git clone https://github.com/TeasOfficial/opencode-weneed-plugin.git \
  ~/.config/opencode/weneed-plugin
```

方式 B：Release 包

```bash
mkdir -p ~/.config/opencode
tar -xzf weneed-plugin-new.tar.gz -C ~/.config/opencode
```

如果旧目录本身是 git clone，也可以直接：

```bash
git -C ~/.config/opencode/weneed-plugin pull --ff-only
```

配置不变。OpenCode 会监听插件目录并重新加载；若没有，`opencode service restart`。

### 回滚

```bash
rm -rf ~/.config/opencode/weneed-plugin
mv ~/.config/opencode/weneed-plugin.bak ~/.config/opencode/weneed-plugin
```

### 临时关闭

在配置的 `options` 里加：

```jsonc
"enabled": false
```

### 完全卸载

1. 删除 `opencode.jsonc` 中的 `plugins` 条目；
2. 删除 `~/.config/opencode/weneed-plugin`；
3. 如仍显示 active，`opencode service restart`。

---

## 10. 安全、成本与合规

- 插件没有任何网络请求；只读取 `seed.txt`，可选写 `debugLog`。
- 它以 OpenCode 服务用户的权限运行，能看到会话内容；服务器上请限制目录权限。
- 部署前建议审阅 `index.js` 和 `weneed.js`，并用 `SHA256SUMS` 校验包完整性。
- 每次请求会增加一些 token：
  - seed + 框架约 1.3–1.6 KB；
  - 工具步 anchor 约几十到一百多字节；
  - 系统规则约 1 KB。
- 上游若对 system 前缀做缓存，稳定的系统规则通常可命中缓存；seed 和工具步 reasoning 可能影响缓存命中，按实际账单评估。
- 原项目与移植版均为 MIT；保留 `LICENSE` 和原始项目链接。

---

## 附录 A：不装插件的最小方案

如果只想快速试用，不部署插件，可以把 seed 追加到全局指令文件：

```bash
mkdir -p ~/.config/opencode
cat >> ~/.config/opencode/AGENTS.md <<'EOF'

（把 seed.txt 的原文粘贴到这里）
EOF
```

或写进默认 agent 的 system：

```jsonc
{
  "agents": {
    "build": {
      "system": "你的原有系统提示词……\n\n（把 seed 原文放在最后）"
    }
  }
}
```

区别：

- `AGENTS.md` 是追加指令，最省事，但不是 DSH 的“task 前 assistant seed”机制。
- `agents.build.system` 会替换该 agent 的 provider 基础提示词，风险更高，建议先备份。
- 完整插件的效果更接近原 DSH 行为。

---

## 附录 B：校验

从 Release 下载 `SHA256SUMS`，与 `weneed-plugin.tar.gz` 放在同一目录：

```bash
sha256sum -c SHA256SUMS
```

`SHA256SUMS` 只包含 `weneed-plugin.tar.gz` 的校验和。

---

## 附录 C：与 DSH 原版的差异

| 能力 | 移植版 |
|---|---|
| 新 task 前 assistant seed | 支持 |
| 工具步 reasoning anchor | 支持；默认短 anchor |
| 工具步完整 seed 重注入 | 支持，`toolStepReasoning: "anchor-seed"` |
| content 填充 | 支持，默认关闭 |
| 压缩语态 | 支持 |
| 系统级规则 | 支持 |
| `seedOrientation: full`（todo / 上下文占用） | 未移植，按 `example` 处理 |
| Team Agent 工具描述提示 | 未移植 |
| `toolResultSeed` / `toolDescriptionSeed` | 未移植 |

---

## 附录 D：相关路径速查

| 内容 | Linux |
|---|---|
| 全局配置 | `~/.config/opencode/opencode.jsonc` |
| XDG 配置 | `$XDG_CONFIG_HOME/opencode/opencode.jsonc` |
| 系统配置 | `/etc/opencode/opencode.json` |
| 日志 | `~/.local/share/opencode/log/opencode.log` |
| 数据目录 | `~/.local/share/opencode` |
| 插件目录 | `~/.config/opencode/weneed-plugin` |

---

## 附录 E：最小验收清单

- [ ] `opencode --version` 为 V2（建议 `>= 2.4.6`）
- [ ] `opencode service status` 正常
- [ ] 插件目录权限可读
- [ ] `opencode.jsonc` 的 `plugins` 只引用一次
- [ ] `/api/plugin` 里 `weneed` 为 `active`
- [ ] 日志无 `Duplicate plugin ID`、无加载错误
- [ ] `debugLog` 能看到 `task` / `tool`
- [ ] 用 DeepSeek Flash 模型跑过一次多步任务
- [ ] 移除临时 `debugLog`
