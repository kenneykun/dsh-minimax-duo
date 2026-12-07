# 安装指南

本插件是一个**纯配置 bundle**（`cordis.patch.yml` + 文档 + 脚本，无 Cordis 代码、无构建步骤），
所以可以直接从 GitHub 在线安装，不需要下载源码再填本地路径。

## 推荐：一条命令从 GitHub 安装

在 DSH 里调用（新会话也可以）：

```text
plugin_manager(action: "install_bundle", target: "github:kenneykun/dsh-minimax-duo")
```

等价的完整写法：

```text
plugin_manager(action: "install_bundle", target: "git+https://github.com/kenneykun/dsh-minimax-duo.git")
```

- 安装的是仓库 **默认分支最新提交**；想锁版本可以加 tag（见 §3）。
- DSH 会把包装进当前 profile 的 `node_modules`，`dsh.bundle.patch` 会被自动应用。
- 装完**新开一个顶层会话**再选模型（模型白名单在会话首次请求时固化，老会话不会回填）。

## 备选：从 npm 安装（发布之后）

```text
plugin_manager(action: "install_bundle", target: "dsh-minimax-duo")
```

发布命令（维护者，需要 npm 登录）：

```bash
npm publish --access public
```

## 备选：本地目录安装（开发调试）

```text
plugin_manager(action: "install_bundle", target: "D:\\learning_on_self\\plugins\\dsh-minimax-duo")
```

本地目录安装是**链接**语义：改文件即时生效，但不经过打包，适合改配置时用。

## 版本锁定与更新

GitHub 安装支持 `#` 后缀锁 ref：

```text
plugin_manager(action: "install_bundle", target: "github:kenneykun/dsh-minimax-duo#v0.4.0")
```

- 更新 = 用同一 target 再执行一次 `install_bundle`（会替换已安装包，需要重启 DSH 才能加载新的 JS 代码；本插件是纯配置，一般重启后生效）。
- 查看已装版本：`plugin_manager(action: "list_plugins")` 里对应行会显示包版本。

## 从旧的本地包迁移

如果之前装的是本地路径版本 `@local/dsh-minimax-duo`：

```text
plugin_manager(action: "remove_bundle", target: "@local/dsh-minimax-duo")
plugin_manager(action: "install_bundle", target: "github:kenneykun/dsh-minimax-duo")
```

## 安装后检查（3 步）

1. `list_subagent_models(provider: "minimax-cn")` 能看到 `MiniMax-M4` / `MiniMax-M3.1-Flash`。
2. 新会话里 `subagent(provider: "minimax-cn", model: "MiniMax-M4", reasoning_effort: "low", prompt: "...")` 能返回。
3. 跑脚本验证线上行为：

   ```bash
   export MINIMAX_API_KEY=<从凭据库注入>
   node node_modules/dsh-minimax-duo/scripts/smoke-test.mjs
   ```

## 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 安装报 registry 404 | `github:` 安装不经过 registry；若网络访问不了 GitHub，改用镜像或本地目录 |
| 装完模型列表没有 M4 | 老会话白名单固化 → 新开顶层会话；仍未出现则检查 `llm-pi-ai` 的 Config 是否含 `providers.minimax-cn` |
| 调用返回 401 / 403 | 凭据缺失：把 `MINIMAX_CN_API_KEY` 写进 DSH 凭据库，不要写进 yml |
| 调用返回 400 `requires adaptive thinking` | 有代码把 reasoning 设成了 `off`；插件只声明 `low/medium/high`，调用点也要显式传 |
| 生图 404 / 模型不存在 | 生图不是 Messages 模型，用 `scripts/image-01.mjs`，不要走 LLM 路由 |
| 安装提示 pending builds | 本包没有 install 脚本，正常不会出现；若出现说明来源被篡改，先检查仓库 |
