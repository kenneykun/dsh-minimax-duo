#!/usr/bin/env node
/**
 * smoke-test.mjs —— 插件三条 smoke test 的可执行版（README 里原本是手工步骤）
 *
 *   node scripts/smoke-test.mjs            # 跑全部
 *   node scripts/smoke-test.mjs --only 2   # 只跑第 2 条
 *
 * 环境变量：
 *   MINIMAX_API_KEY / MINIMAX_CN_API_KEY   必填
 *   MINIMAX_BASE_URL                       可选，默认 https://api.minimaxi.com/anthropic
 *   MINIMAX_MODEL                          可选，默认 MiniMax-M4
 *
 * 测试内容（与 README 一致）：
 *   1 基本打通：一次 Messages 调用返回 200 且有文本
 *   2 effort 生效：同一 prompt 分别 low / high，比较 output_tokens
 *   3 图像输入：发一张 1x1 PNG，确认 200（模型能读图）
 *
 * 退出码：0 全过；1 有失败。
 */

const BASE = (process.env.MINIMAX_BASE_URL || "https://api.minimaxi.com/anthropic").replace(
  /\/$/,
  "",
);
const MODEL = process.env.MINIMAX_MODEL || "MiniMax-M4";
const KEY = process.env.MINIMAX_API_KEY || process.env.MINIMAX_CN_API_KEY || "";
const ANTHROPIC_VERSION = "2023-06-01";
const TIMEOUT_MS = 120_000;

// 1x1 透明 PNG
const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function contentText(payload) {
  const blocks = payload?.content;
  if (!Array.isArray(blocks)) return "";
  return blocks
    .filter((b) => b && b.type === "text")
    .map((b) => b.text || "")
    .join("\n");
}

async function messages({ prompt, effort, image = false, maxTokens = 256 }) {
  const content = image
    ? [
        { type: "image", source: { type: "base64", media_type: "image/png", data: PNG_1PX } },
        { type: "text", text: prompt },
      ]
    : [{ type: "text", text: prompt }];

  const res = await fetch(`${BASE}/v1/messages`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": KEY,
      "anthropic-version": ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: maxTokens,
      // 硬约束：M4 不能关思考，adaptive 才走 effort 分支
      thinking: { type: "adaptive" },
      output_config: { effort },
      messages: [{ role: "user", content }],
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
  return JSON.parse(text);
}

function hit(pass, label, detail) {
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  return pass;
}

async function main() {
  if (!KEY) {
    console.error(
      "[smoke] 缺少 MINIMAX_API_KEY / MINIMAX_CN_API_KEY（从凭据库注入，勿写文件）",
    );
    process.exitCode = 1;
    return;
  }

  const onlyArg = process.argv.indexOf("--only");
  const only = onlyArg >= 0 ? Number(process.argv[onlyArg + 1]) : 0;
  const results = [];

  // ---------- 1 基本打通 ----------
  if (!only || only === 1) {
    try {
      const r = await messages({ prompt: "只回复两个字：收到", effort: "low", maxTokens: 32 });
      const t = contentText(r);
      results.push(
        hit(t.length > 0, "1 基本打通", `model=${r.model} text=${JSON.stringify(t.slice(0, 40))}`),
      );
    } catch (e) {
      results.push(hit(false, "1 基本打通", e.message));
    }
  }

  // ---------- 2 effort 生效 ----------
  if (!only || only === 2) {
    try {
      const prompt = "用三句话解释为什么分层模型（决策层/生产层）比单一模型更省成本。";
      const low = await messages({ prompt, effort: "low", maxTokens: 900 });
      const high = await messages({ prompt, effort: "high", maxTokens: 900 });
      const lo = low?.usage?.output_tokens ?? 0;
      const hi = high?.usage?.output_tokens ?? 0;
      const ratio = lo > 0 ? (hi / lo).toFixed(2) : "n/a";
      // high 的输出应当明显多于 low；留 20% 容差
      const pass = hi > 0 && lo > 0 && hi >= lo * 1.2;
      results.push(
        hit(pass, "2 effort 生效", `low=${lo} high=${hi} ratio=${ratio}（期望 high ≥ low×1.2）`),
      );
    } catch (e) {
      results.push(hit(false, "2 effort 生效", e.message));
    }
  }

  // ---------- 3 图像输入 ----------
  if (!only || only === 3) {
    try {
      const r = await messages({
        prompt: "这张图是什么颜色？只回答颜色。",
        effort: "low",
        image: true,
      });
      results.push(hit(true, "3 图像输入", `text=${JSON.stringify(contentText(r).slice(0, 40))}`));
    } catch (e) {
      results.push(hit(false, "3 图像输入", e.message));
    }
  }

  const failed = results.filter((x) => !x).length;
  console.log(
    `\n[smoke] ${results.length - failed}/${results.length} 通过（model=${MODEL} base=${BASE}）`,
  );
  // 不用 process.exit()：Node 24 上它会在 fetch 的 keep-alive 句柄未释放时触发
  // libuv 断言（UV_HANDLE_CLOSING）。设置 exitCode 让事件循环自然退出。
  process.exitCode = failed === 0 ? 0 : 1;
}

main().catch((e) => {
  console.error(`[smoke] 未捕获错误: ${e?.message || e}`);
  process.exitCode = 1;
});
