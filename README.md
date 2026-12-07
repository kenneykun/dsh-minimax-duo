# @local/dsh-minimax-duo

给已挂载的 `@deepseek-ai/dsh-llm-pi-ai` 补一条 MiniMax 路由，让 DSH 里能同时用：

- **DeepSeek V4.1 Flash**（`deepseek-official` / `deepseek-flash`）—— 生产层，长上下文、便宜、可批量；
- **MiniMax M4**（`minimax-cn` / `MiniMax-M4`）—— 决策层，规划、疑难诊断、评审、3D/引擎；
- **MiniMax image-01**（图像生成，独立 REST）—— 素材层，头像/插画/徽章，不进推理链路。

这是**纯配置 bundle**（`cordis.patch.yml`），不含 Cordis 插件代码；另外附带两个零依赖脚本，
把「smoke test」和「image-01 生图」从手工步骤变成可执行命令。

## 文档索引

| 文档 | 作用 | 什么时候读 |
|---|---|---|
| **[docs/duo-collaboration-spec.md](docs/duo-collaboration-spec.md)** | **DS × MiniMax 协作规范 v1.0（强约束）** | 每次调用 MiniMax 前；争论「该谁做」时 |
| [docs/duo-model-playbook.md](docs/duo-model-playbook.md) | 为什么分层、成本推导、路由矩阵、度量方法 | 做预算/选型/复盘时 |
| [docs/usage-notes.md](docs/usage-notes.md) | **真实会话里的表现、踩坑、成本感** | 调整配置前；怀疑「上次怎么做的」时 |
| [docs/install.md](docs/install.md) | **在线安装、版本锁定、迁移、排障** | 安装/升级时 |
| 本 README | 功能、线上实测事实、smoke test、脚本、卸载 | 首次安装、排障时 |

## 三条最容易踩的线

1. **禁止给 M4 设 `off`**：MiniMax 拒绝关闭思考，`thinking:{type:"disabled"}` 直接 400；只能在 `low / medium / high` 里选。
2. **effort 必须显式传**：M4 默认 `max`，不传等于按 max 计费（输出 ¥20/MTok）。评审用 `low`、架构用 `medium`、开放式 3D/引擎才给 `high`。
3. **M4 的结论不是验收**：DS 必须用测试/像素/清单独立证明；M4 没看到图时不许假装看过（见规范 §4.4）。

> 完整强制项、简报六段式、产物形状、图像生成规范、失败处理、成本纪律、变更流程，全部在
> **[docs/duo-collaboration-spec.md](docs/duo-collaboration-spec.md)**。

## 为什么走 pi-ai 而不是新写 adapter

本机 pi-ai 的内置 catalog 已经声明了 `minimax` / `minimax-cn` 两个 provider（Anthropic Messages 协议，端点与凭据环境名都是现成的），但 catalog 生成于 2026-10-15，**只收录到 MiniMax-M2.7**。adapter 支持用 `models` 列表整条覆盖路由的模型清单，所以补 M4 只需要配置，不需要写适配器。

## 安装（在线一条命令）

1. 领一把 MiniMax 国内站 API Key，通过 DSH 凭据写入（不要写进任何 yml）：

   ```text
   MINIMAX_CN_API_KEY
   ```

2. 直接从 GitHub 安装 bundle —— 不用下载、不用填本地路径：

   ```text
   plugin_manager(action: "install_bundle", target: "github:kenneykun/dsh-minimax-duo")
   ```

   锁版本：`...duo#v0.4.0`。npm 发布后也可用 `target: "dsh-minimax-duo"`。
   本地目录安装只用于开发调试，见 [docs/install.md](docs/install.md)。

3. **新开一个顶层会话**，确认路由出现：

   ```text
   list_subagent_models(provider: "minimax-cn")
   ```

   若返回空，去 **Settings → Subagent** 把 MiniMax M4 加进"子代理可选模型"，或直接检查 `llm-pi-ai` 的 Config 是否已带上 `providers.minimax-cn`。
   模型白名单在会话首次请求时固化，老会话不会回填。

## 三条 smoke test（可执行版）

装完先跑这三条。原来它们是 README 里的手工步骤，现在有脚本（零依赖，Node 18+）：

```bash
export MINIMAX_API_KEY=...   # 从凭据库注入，勿写入文件
node scripts/smoke-test.mjs            # 全部
node scripts/smoke-test.mjs --only 2   # 只测 effort
```

| # | 测什么 | 通过标准 | 脚本行为 |
|---|---|---|---|
| 1 | 基本打通 | 200 且有文本 | 一次 `messages` 调用，要求回「收到」 |
| 2 | effort 是否真的到线上 | `high` 的 output_tokens ≥ `low` × 1.2 | 同 prompt 跑 low/high 并打印比值 |
| 3 | 图像输入 | 200 且能描述 | 发 1×1 PNG，问「什么颜色」 |

第 2 条是最值得花时间的：M4 输出 ¥20/MTok 是账单主项，effort 没生效等于默认 `max` 在跑。

**2026-12-07 实测**（本脚本直连 API）：`1 基本打通` PASS；`2 effort` PASS —— low=89 / high=136
output tokens（ratio 1.53）；`3 图像输入` PASS（1×1 PNG 回答「靛蓝色」）。
注意：这条验证的是 **Messages API 直连**；DSH 内经 pi-ai 的附件转换仍属待验证项。

## 图像生成（image-01）

**image-01 不是 LLM 模型**：`image_generation` 是独立 REST 端点，`/v1/messages` 上没有它。
早期 profile 里曾有一条 `MiniMax-H3-Image` 占位模型，挂进 LLM 路由后永远无法生成图，
0.3.0 已从配置中移除；生图统一走脚本：

```bash
node scripts/image-01.mjs \
  --prompt "Photorealistic tactical unit portrait, head and shoulders, dark slate blue studio background, cyan rim light, no text" \
  --out assets/assault.jpg --ratio 1:1
```

- 端点 `https://api.minimaxi.com/v1/image_generation`，模型 `image-01`，`response_format: base64`。
- 返回的 base64 解码后是 **JPEG**（magic `FF D8 FF`），脚本会自动把扩展名修正为 `.jpg`。
- 头像 1024²、插画 1024×576；一批图必须锁同一背景色/构图/光照方向。
- 生成后必须登记 `art/ASSET_MANIFEST.json`（path/type/status/source/license/notes）。
- 规范见 [docs/duo-collaboration-spec.md](docs/duo-collaboration-spec.md) §5。

## 配置要点（0.3.0 与线上 profile 对齐）

| 项 | 值 | 说明 |
|---|---|---|
| 路由 | `minimax-cn` → `https://api.minimaxi.com/anthropic` | 国际站段默认注释，需要时取消 |
| 模型 | `MiniMax-M4` / `MiniMax-M3.1-Flash` | 都强制 adaptive thinking |
| effort | `low / medium / high` | 只声明三档；`xhigh/max` 会回落 `high` |
| 子代理白名单 | M4、M3.1-Flash、deepseek-flash、deepseek-v4-pro | M3.1-Flash / v4-pro 仅作降级备选 |
| 已移除 | `MiniMax-H3-Image` | 无效占位（Messages 协议里没有生图模型） |

## 直接打 API 验到的线上事实（2026-12-04，2026-12-07 复核）

绕过 DSH 直接对 `https://api.minimaxi.com/anthropic/v1/messages` 实测，结论如下——**这些不是文档推断，是返回体/报错原文**：

| 事实 | 证据 |
|---|---|
| key / 端点 / 模型名都通 | `MiniMax-M4` 返回 200，`stop_reason=end_turn` |
| **关思考会被拒** | `thinking:{type:"disabled"}` → 400 `model "MiniMax-M4" requires adaptive thinking`（M3.1-Flash 同样报错） |
| `adaptive` + `output_config.effort` 有效 | low=247 / max=353 thinking tokens，档位确实改变了思考量 |
| `thinking:{type:"enabled",budget_tokens}` 也接受 | 200，但 effort 字段就不再起作用 |
| 工具调用 + 工具上的 `cache_control` 都接受 | 返回 `tool_use` 块，正常 |
| 提示缓存真的生效 | `cache_read_input_tokens` 192 / 128（非 0） |

由此产生两条硬约束，写进配置了：

1. **`compat.forceAdaptiveThinking: true` 必须开**。不开的话 pi-ai 走 budget 分支，`output_config.effort` 根本不会发出去，`reasoningEfforts` 就是摆设。
2. **永远不给这两个模型选 "off"**。MiniMax 拒绝禁用思考；声明里只放 `low/medium/high` 三档，路由默认 `medium`。任何把 reasoning 设为 off 的会话/子代理都会 400。

## 已知未验证项

- **视频输入**：pi-ai 的模型 `input` 枚举只有 `text` / `image`，所以 DSH 内 M4 拿到的是抽帧图，不是原生视频。需要原生视频就直连 MiniMax Messages API，绕过 DSH。
- **并发上限**：MiniMax 未公布 M4 并发。批量任务一律走 Flash（并发 2500），M4 只做低频决策。
- **图像输入经 DSH**：直接打 API 已测通（2026-12-07，`smoke-test.mjs --only 3`）；
  pi-ai 这层的附件转换尚未单独验证。

## 卸载

```text
plugin_manager(action: "remove_bundle", target: "dsh-minimax-duo")
```

从旧本地包迁移：先 `remove_bundle("@local/dsh-minimax-duo")`，再按上面在线安装。

卸载后 `llm-pi-ai` 回到空 `providers`，已保存的模型选择在请求时会失败——把 Session 的模型切回 `deepseek-flash` 再卸。
