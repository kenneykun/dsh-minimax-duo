# DS × MiniMax 系列模型协作规范（v1.0）

> 状态：生效
> 版本：v1.0 · 2026-12-07
> 适用：DeepSeek Harness（下称 DSH / DS）里所有调用 MiniMax 系列模型的场景
> 配套：`docs/duo-model-playbook.md`（为什么这样分工、成本推导）、`README.md`（插件安装与线上实测事实）
>
> 本规范是**约束**，不是建议。文中「必须 / 禁止」为强制项；「建议」为默认做法，偏离时必须在提交说明里写理由。

---

## 0. 元信息

| 项 | 值 |
|---|---|
| 规范版本 | v1.0 |
| 生效日期 | 2026-12-07 |
| 维护者 | DS 主代理（本仓库） |
| 变更方式 | 见 §9「变更管理」；每次改动升次版本号并更新 CHANGELOG 段落 |
| 依据 | 2026-12-04 直连 `api.minimaxi.com/anthropic/v1/messages` 实测 + 2026-12-06/07 本机 DSH 实跑记录 |

---

## 1. 术语与模型清单

- **DS**：DSH 的根代理及其下属实现型子代理，默认路由 `deepseek-official / deepseek-flash`。定位：**生产层（手）**。
- **MiniMax 系列**：
  - **M4**（`minimax-cn / MiniMax-M4`）：文本决策模型，强制思考。定位：**决策层（脑）**。
  - **M3.1-Flash**（`minimax-cn / MiniMax-M3.1-Flash`）：轻量文本路由，定位与 DS 重叠，**默认不用**，仅在 M4 不可用时降级。
  - **image-01**：图像生成模型（`https://api.minimaxi.com/v1/image_generation`）。定位：**素材生成**，不进推理链路。

### 1.1 硬事实（必须记住，写错就是线上事故）

| # | 事实 | 后果 |
|---|---|---|
| F1 | M4 / M3.1-Flash **拒绝关闭思考**（`thinking:{type:"disabled"}` → 400 `requires adaptive thinking`） | 任何把 reasoning 设为 `off` 的会话/子代理必 400 |
| F2 | 插件已开 `compat.forceAdaptiveThinking: true`；不开则 `output_config.effort` 不发出，档位失效 | effort 白设 |
| F3 | 只声明 `low / medium / high` 三档；`xhigh`/`max` 会回落到 `high` | 想要 max 实际拿到 high |
| F4 | 模型白名单在**会话首次请求时固化**，老会话不会回填 | 选不到 M4 时先新开会话，别改配置后原地重试 |
| F5 | M4 并发上限未公布；DS Flash 有 2500 并发 | 批量任务只走 DS |
| F6 | image-01 返回 `response_format=base64` 的实际内容是 **JPEG**（magic `FF D8 FF`），不是 PNG | 落盘必须存 `.jpg`，否则处处踩坑 |
| F7 | 凭据只通过 DSH 凭据库注入（`MINIMAX_CN_API_KEY` / `MINIMAX_API_KEY`），**禁止**写进 yml、脚本、文档、提交 | 泄露事故 |

---

## 2. 角色矩阵（必须）

| 工作 | 归属 | 说明 |
|---|---|---|
| 读代码、改代码、跑测试、提交 | **DS** | M4 不落地实现；M4 的产物是文字卡 |
| 架构取舍、跨模块方案、错一次返工很贵的决策 | **M4** | 一次决策一个子代理，产物落地即回收 |
| 审美/风格评审、界面与 3D 方向判断 | **M4** | 必须附截图路径 + 文字事实；M4 看不到图时按 §4.4 降级 |
| 疑难 bug（同一验收失败 ≥2 次且签名不同） | **M4** | 升级触发器，见 §3.3 |
| 批量内容（文案、数值表、全库普查、批量重命名） | **DS** | 禁止派 M4 |
| 有明确验收判据的常规改动 | **DS** | 禁止「先问 M4 再动手」 |
| 生成插画、头像、徽章、关卡插图 | **image-01** | 生成后由 DS 验收尺寸/风格/命名并登记 |
| 最终验收、像素级校验、回归 | **DS** | 任何模型的自述都不能当验收证据 |

**一句话**：M4 只回答「做什么 / 为什么」，DS 负责「怎么做 / 证明做成了」。

---

## 3. 路由决策（必须）

### 3.1 决策顺序

1. 有**可自动判真的验收判据**（测试、断言、像素阈值、编译通过）→ **DS**，`effort=off`。
2. 需求有歧义、验收判据未定义、改动面 ≥3 文件或跨模块契约 → **M4**，`effort=medium`。
3. 同一验收连续失败 ≥2 次且失败签名不同 → **M4**，`effort=medium`，并附失败签名。
4. 从大日志/依赖树定位根因（输入大、输出短）→ **M4**，`effort=low`。
5. 开放式 3D / shader / 引擎管线设计 → **M4**，`effort=high`。
6. 需要素材 → **image-01**，生成后用 DS 验收；**禁止**让 M4 凭空描述「图里应该有什么」代替生成。

### 3.2 effort 档位（必须显式传，禁止依赖默认）

| 场景 | effort | 理由 |
|---|---|---|
| 评审、验收单审查、diff 评审 | `low` | 输出短，判断价值高 |
| 根因定位（日志/依赖树） | `low` | 输入大输出短 |
| 架构、跨模块、歧义诊断 | `medium` | 默认档 |
| 开放式 3D/引擎/审美方向 | `high` | 只有这类才值得 |
| 批量/机械任务 | —— | **不允许**上 M4 |

> M4 默认 `max`；不显式传 effort 等于按 max 计费（输出 ¥20/MTok，是账单主项）。

### 3.3 升级触发器（满足任一即升级，不讨论）

- 同一验收测试连续失败 ≥2 次，且两次失败签名不同（说明 DS 在猜）；
- 改动面 ≥3 文件或涉及跨模块契约；
- 需要看画面/动效才能判断，而 DS 无法用像素或日志量化；
- 需求本身有歧义、验收判据尚未定义。

### 3.4 反向红线（禁止）

- 禁止让 M4 写批量内容（台词、数值表、本地化、全库替换）；
- 禁止让 M4 产出超过 ~4K token 的长文——需要长产出时用 DS；
- 禁止在同一会话里反复切换 DS/M4 路由（换一次路由 = 重付一次冷缓存输入，缓存价差 7.5×）；
- 禁止把 M4 当"陪伴式编码"挂在长会话里（每轮都在思考，上下文越滚越贵）；
- 禁止用 M4 的输出直接当验收结论（见 §6）。

---

## 4. 调用契约（必须）

### 4.1 subagent 调用模板

```text
subagent(
  provider: "minimax-cn",
  model: "MiniMax-M4",
  reasoning_effort: "low|medium|high",   # 必填，按 §3.2
  name: "m4-<用途>",                      # 便于 list_agents / 任务板追踪
  description: "<≤5 字用途>",
  prompt: "<六段式简报，见 §4.2>"
)
```

- 一次决策一个子代理；产物落地后不再复用该子代理（避免上下文滚雪球）。
- 需要在同一上下文上继续追问时，用 `send_message` 续同一个子代理，而不是新开（避免重复冷缓存）。

### 4.2 简报六段式（派给 M4 的 prompt 必须包含）

```text
目标：<一句话，可验收的成功状态>
现状：<已定位的最小事实集：文件:行、函数名、报错签名；不要贴全量日志>
约束：<不能动的接口/风格/预算/平台限制>
已试：<DS 试过的方案 + 精确失败签名：测试名、断言行、帧号>
产物：<计划卡 / 诊断卡 / 评审意见，指定形状与长度上限>
判据：<谁能证明完成：测试名、截图路径、指标阈值>
```

- 简报建议 ≤2K token。M4 输入 ¥5/MTok，贴全量日志不如先由 DS 提炼三行事实。
- 涉及本机事实（路径、命令、版本）必须给绝对路径或项目相对路径；不要让 M4 猜。

### 4.3 产物形状（只允许两种 + 评审）

- **计划卡**：改哪些文件 → 每个文件改什么 → 顺序 → 每步验收判据。DS 逐条执行。
- **诊断卡**：根因一句 + 证据三行 + 修复方案二选一（推荐项 + 代价）。DS 执行推荐项。
- **评审意见**：优点 / 问题按严重度排序 / 每条「改什么 → 改成什么 → 为什么」/ P0-P2 优先级。

### 4.4 证据包规范（看图场景）

- 截图必须给**绝对路径**，并注明：生成时间、对应 commit 或轮次、分辨率。
- 若 M4 侧没有 `read_image` 工具，必须在 prompt 里补**文字事实**（调色板 hex、坐标、尺寸、已知问题清单），并明确要求「基于文字与源码评审，不确定的标注为未验证」。
- **禁止**把「M4 说它看了图」当作证据。DS 必须抽查 M4 对图的具体描述（颜色、位置、元素）是否与像素一致；不一致则该轮评审结论整体降级。
- 动态画面（动效/动画）不能只给静帧：DS 出多帧或 GIF 抽帧，并在 prompt 里说明帧序。

### 4.5 输出要求

- 结论先行；每条必须可执行（含 hex / 字号 / 坐标 / 时长 / 文件路径等具体值）。
- 明确列出「未验证项」与「不建议做」。
- 中文输出；代码/命令/标识符保留原文。

---

## 5. 图像生成规范（image-01，必须）

### 5.1 调用

```text
POST https://api.minimaxi.com/v1/image_generation
Authorization: Bearer $MINIMAX_API_KEY（从凭据库注入，不得落盘）
{
  "model": "image-01",
  "prompt": "<英文或中文提示词>",
  "aspect_ratio": "1:1" | "16:9" | "3:4" ...,
  "response_format": "base64",
  "n": 1
}
```

- 返回体 `data.image_base64[]` 解码后是 **JPEG**（`FF D8 FF`），保存为 `.jpg`。
- 零依赖脚本：`node scripts/image-01.mjs --prompt "..." --out assets/x.jpg --ratio 1:1`；
  脚本会自动校验 JPEG magic、修正扩展名、对 429/5xx 退避重试。
- 其它生成脚本一律**读环境变量**，禁止把 key 写入脚本。

### 5.2 落盘与登记

| 项 | 规则 |
|---|---|
| 目录 | 游戏素材 `godot_shell/assets/portraits_art/`、插画 `godot_shell/assets/art/`、图标 `godot_shell/assets/icons/` |
| 命名 | `<用途>_<主题>.jpg`（小写下划线，禁止空格与中文） |
| 尺寸 | 头像 1024²；插画 1024×576；徽章 256²；同一批必须同尺寸 |
| 登记 | 必须写入 `art/ASSET_MANIFEST.json`：`path / type / status / source / license / notes`；`license` 统一 `AI-generated; no third-party source assets` |
| 验收 | 打开图片确认：无文字水印、无畸形肢体、背景统一、构图朝向正确；不合格重生成，不将就 |

### 5.3 提示词模板（头像）

```text
Photorealistic tactical unit portrait, <兵种描述>, head and shoulders, centered,
dark slate blue studio background, cyan rim light, shallow depth of field,
cinematic lighting, no text, no watermark, 1024x1024
```

- 一批 6 张必须锁定「背景色 + 构图 + 光照方向」三要素，避免拼在一起风格不一。
- 插画：`top-down tactical sand table diorama, dark slate blue, cyan rim light, miniature terrain, no text, no UI`。

### 5.4 禁止

- 禁止用生成图做 UI 图标/按钮/进度条（必须可随主题变色，用 SVG）；
- 禁止用生成图替换 3D 场景的 PBR 贴图（会破坏材质一致性）；
- 禁止让 M4「描述图」代替实际生成后再验收。

---

## 6. 验证义务（必须）

DS 是唯一验收方。任何 MiniMax 产物都要独立验证：

| 产物 | 最低验证 |
|---|---|
| 计划卡/诊断卡 | 按判据执行后跑对应测试；失败则带失败签名回问，不盲改 |
| 评审意见 | 抽查 3 条事实（文件行号、像素值、元素位置）是否成立 |
| 生成图 | 打开确认 + 尺寸/格式/命名/清单校验（`pytest tests/art -q`） |
| 成本判断 | 用自己的统计核对 token/effort 是否按 §3.2 执行 |

- 采纳 M4 结论时，提交说明里写：`来源: M4(<effort>)`；不采纳时写一句原因。
- 每轮结束记录：M4 调用次数、effort 分布、采纳率。**max 档占比 >10% 视为异常**。

---

## 7. 失败处理（必须）

| 现象 | 处理 |
|---|---|
| 400 `requires adaptive thinking` | 检查调用点是否传了 `off`；改回 `low/medium/high`，不要重试原参数 |
| effort 似乎没生效 | 检查 `compat.forceAdaptiveThinking: true` 是否在路由配置里；对比 low/high 的 thinking token |
| `not allowed for this Session` | 会话白名单固化 → 新开顶层会话再选 M4 |
| 429 / 超时 | M4 重试 1 次；仍失败则 DS 自己做或降级 M3.1-Flash，并记录 |
| 返回空 / 只回一句空话 | 视为失败；补事实后重问一次，仍空则降级 |
| 无 `read_image` 工具 | 走 §4.4 文字事实降级，不要假装看过图 |
| 需要视频/原生多模态 | DSH 内经 pi-ai 只有 text/image；要原生视频直连 MiniMax Messages API，且不得写入常规流程 |
| 凭据缺失 | 停，向用户要；禁止把 key 写进文件 |

---

## 8. 成本与并发纪律（必须）

- **预算比例**：按 token 花费 **M4 ≤20% / DS ≥80%**；按任务数 **M4 ≤5%**。偏离说明在拿 M4 干有界任务。
- **单任务 M4 次数**：常规 ≤3 次；超过说明简报没给够事实，先补事实再问。
- **批量任务**：一律 DS；M4 并发未知，禁止批量并发调用。
- **缓存前缀稳定**：系统提示与工具定义放最前且不在会话中途改动；缓存命中 <60% 视为前缀在抖。
- **闲时批跑**：可延后的量产任务排到 DS 闲时（北京时间工作日 18:00–次日 09:00、午休、周末节假日），成本减半。

---

## 9. 变更管理（必须）

1. 规范改动：修改本文件 → 升次版本号（v1.x）→ 在提交说明写「规范: 改了什么/为什么」。
2. 路由/档位/模型清单改动：必须同时更新 `cordis.patch.yml` 注释与本规范 §1/§3。
3. 每次改完必须跑三条 smoke test：`node scripts/smoke-test.mjs`
   （基本打通 / effort 生效 / 图像输入；见 `README.md`）。
4. 提交信息格式：`docs(spec): <一句话>` 或 `feat(route): <一句话>`；禁止把 key、日志、临时截图提交。
5. 兼容性：老会话白名单固化，规范变更只对新会话生效；必须在提交说明里提示「需新开会话」。

---

## 10. 附录

### 10.1 检查清单（DoD）

- [ ] 是否显式传了 `provider/model/reasoning_effort`？
- [ ] 简报是否六段齐全、≤2K token、无全量日志？
- [ ] 是否附了绝对路径截图/文件与生成时间？
- [ ] M4 产物是否落到「计划卡/诊断卡/评审意见」三形状之一？
- [ ] 是否用 DS 独立验证了判据（测试/像素/清单）？
- [ ] 提交说明是否写了 `来源: M4(<effort>)` 或拒绝理由？
- [ ] 本轮 M4 调用是否 ≤3 次、max 占比是否为 0？

### 10.2 常用命令

```text
list_subagent_models(provider: "minimax-cn")
subagent(provider: "minimax-cn", model: "MiniMax-M4", reasoning_effort: "low", name: "m4-review", prompt: "<六段式>")
```

```bash
# 三条 smoke test
export MINIMAX_API_KEY=<从凭据库注入，不落盘>
node scripts/smoke-test.mjs
node scripts/smoke-test.mjs --only 2

# image-01 生图（自动修正 .jpg 扩展名）
node scripts/image-01.mjs --prompt "<提示词>" --out assets/x.jpg --ratio 1:1
```

### 10.3 相关文档

- `README.md`：插件安装、线上实测事实、smoke test、脚本用法
- `docs/duo-model-playbook.md`：为什么分层、成本推导、路由矩阵、度量方法
- `docs/usage-notes.md`：真实会话表现、踩坑记录、成本感、待验证项
