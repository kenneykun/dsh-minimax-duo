# Changelog

## 0.4.1 — 2026-12-07

- 补在线安装的实测记录：`install_bundle(target: "github:kenneykun/dsh-minimax-duo")`
  在真实 profile 上成功（pnpm v11.28.5 / 2.8s / applied），profile 依赖与 bundles 正确写入。
- 记录迁移残留：移除旧 `link:` 包后可能留下符号链接，需手动 `rmdir`。
- 新增「生效问题」说明：profile 同 id 覆盖段会整段替换 bundle config，
  旧的 `MiniMax-H3-Image` 占位因此可能继续生效；安装后应删除 profile 里的
  `llm-pi-ai` / `subagent-model-selection-settings` 覆盖段并重启。
- 安装后 smoke test 3/3 通过（low=94 / high=301，ratio 3.20；图像输入 PASS）。

## 0.4.0 — 2026-12-07

- **改为可在线安装**：包名 `@local/dsh-minimax-duo` → **`dsh-minimax-duo`**，去掉 `private`，
  补 `repository/license/keywords`，DSH 可直接
  `install_bundle(target: "github:kenneykun/dsh-minimax-duo")` 安装，不再需要本地路径。
- 新增插件列表展示元数据：`locale/en.json` + `locale/zh.json`（`meta.title/description`）
  与 `icon.svg`，并在 package.json 声明 `./locale/*.json`、`./icon` 导出；`files` 同步。
- 新增 `docs/install.md`：GitHub / npm / 本地三种安装方式、`#tag` 版本锁定、从旧包迁移、
  安装后三步检查、常见报错（registry 404、白名单固化、401、adaptive thinking 400、生图 404）。
- README 安装段改为「在线一条命令」，卸载目标同步为新包名。

## 0.3.1 — 2026-12-07

- **修复脚本退出崩溃**：Node 24 上 `process.exit()` 与 fetch keep-alive 句柄冲突会触发
  libuv `UV_HANDLE_CLOSING` 断言（`smoke-test.mjs --only 2` 实测复现）。两个脚本改为
  `process.exitCode` + 自然退出，重跑三条 smoke test 全部 PASS。
- **补实测数据**（直连 Messages API）：1 基本打通 PASS；2 effort PASS（low=89 / high=136，
  ratio 1.53）；3 图像输入 PASS（1×1 PNG 回答「靛蓝色」）→ 图像输入从"未验证"改为"直连可用"。
- README / usage-notes 同步实测结论；明确 DSH 附件转换仍待验证。

## 0.3.0 — 2026-12-07

按真实会话（2026-12-06/07）的使用情况改进：

- **移除无效路由模型 `MiniMax-H3-Image`**：image_generation 是独立 REST 端点，Messages 协议里没有生图模型，
  挂在 LLM 路由上永远无法工作。生图改由 `scripts/image-01.mjs` 承担。
- **配置与线上 profile 对齐**：两个模型补 `chatTemplateKwargs/Args` 空表；子代理白名单同步为
  M4 / M3.1-Flash / deepseek-flash / deepseek-v4-pro（后两者仅降级备选）。
- **新增 `scripts/smoke-test.mjs`**：把 README 的三条 smoke test 变成可执行命令，
  自动比较 low/high 的 output_tokens，并支持 1×1 PNG 图像输入测试。
- **新增 `scripts/image-01.mjs`**：零依赖生图脚本，校验 JPEG magic、自动修正 `.jpg` 扩展名、
  429/5xx 退避重试，并提示登记 ASSET_MANIFEST。
- **新增 `docs/usage-notes.md`**：真实调用表现、6 条踩坑记录（截图时效、read_image 缺失、
  effort 漏传、会话白名单固化、image-01 非 Messages 模型、JPEG 返回）、成本感与待验证项。
- README 增加「脚本」「配置要点」「图像生成」章节；规范 §5/§9/§10.2 引用新脚本。

## 0.2.0 — 2026-12-07

- 新增 **`docs/duo-collaboration-spec.md`**：DS × MiniMax 协作规范 v1.0（强制项：路由决策、effort 档位、简报六段式、产物形状、证据包、图像生成、验证义务、失败处理、成本纪律、变更管理）。
- README 重写为「文档索引 + 三条红线 + 安装/实测/smoke test」，补 image-01 实测事实（返回 JPEG、落盘/登记规则）。
- vendor `docs/duo-model-playbook.md`（打法/成本推导），并在头部标注「与规范冲突时以规范为准」。
- 仅文档与元数据变更，`cordis.patch.yml` 未改，路由行为不变。

## 0.1.0 — 2026-12-04

- 初始版本：给 `llm-pi-ai` 增加 `minimax-cn` 路由（`MiniMax-M4` / `MiniMax-M3.1-Flash`），
  含 `compat.forceAdaptiveThinking` 与 `low/medium/high` 三档 effort；子代理模型白名单。
