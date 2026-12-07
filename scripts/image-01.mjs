#!/usr/bin/env node
/**
 * image-01.mjs —— MiniMax 图像生成（image-01）命令行封装
 *
 * 为什么单独写成脚本，而不是加进 llm-pi-ai 的路由：
 *   image_generation 是独立的 REST 端点，不是 Anthropic Messages 协议，
 *   塞进 LLM 路由只会得到一条永远 404/400 的「模型」。详见 docs/duo-collaboration-spec.md §5。
 *
 * 用法：
 *   MINIMAX_API_KEY=... node scripts/image-01.mjs \
 *     --prompt "Photorealistic tactical unit portrait..." \
 *     --out assets/assault.jpg --ratio 1:1
 *
 * 退出码：0 成功；1 参数/网络/格式错误。
 */

import { writeFile, mkdir } from "node:fs/promises";
import { dirname, extname } from "node:path";
import { Buffer } from "node:buffer";

const ENDPOINT =
  process.env.MINIMAX_IMAGE_ENDPOINT || "https://api.minimaxi.com/v1/image_generation";
const MODEL = process.env.MINIMAX_IMAGE_MODEL || "image-01";
const TIMEOUT_MS = 180_000;

function arg(name, fallback = "") {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function requestOnce(prompt, ratio, count) {
  const res = await fetch(ENDPOINT, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${process.env.MINIMAX_API_KEY}`,
    },
    body: JSON.stringify({
      model: MODEL,
      prompt,
      aspect_ratio: ratio,
      response_format: "base64",
      n: count,
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}: ${text.slice(0, 400)}`);
    err.status = res.status;
    throw err;
  }
  return JSON.parse(text);
}

async function withRetry(fn, tries = 3) {
  let last;
  for (let i = 1; i <= tries; i++) {
    try {
      return await fn();
    } catch (e) {
      last = e;
      const retriable = !e.status || e.status === 429 || e.status >= 500;
      if (!retriable || i === tries) break;
      const wait = 1500 * i;
      console.error(`[image-01] 第 ${i} 次失败（${e.message.slice(0, 120)}），${wait}ms 后重试`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  throw last;
}

async function main() {
  const prompt = arg("prompt");
  const out = arg("out");
  const ratio = arg("ratio", "1:1");
  const count = Number(arg("n", "1"));

  if (!prompt) throw new Error("缺少 --prompt");
  if (!out) throw new Error("缺少 --out（建议 .jpg）");

  const key = process.env.MINIMAX_API_KEY || process.env.MINIMAX_CN_API_KEY || "";
  if (!key) throw new Error("缺少 MINIMAX_API_KEY / MINIMAX_CN_API_KEY（请从凭据库注入，勿写入文件）");
  process.env.MINIMAX_API_KEY = key;

  const data = await withRetry(() => requestOnce(prompt, ratio, count));

  const b64 = data?.data?.image_base64?.[0];
  if (typeof b64 !== "string" || b64.length === 0) {
    throw new Error(`返回体缺少 data.image_base64[0]：${JSON.stringify(data).slice(0, 300)}`);
  }

  const buf = Buffer.from(b64, "base64");
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
    throw new Error(
      `解码结果不是 JPEG（magic=${buf.subarray(0, 4).toString("hex")}）。` +
        "接口返回的是 JPEG，落盘扩展名必须是 .jpg。",
    );
  }

  let outPath = out;
  const ext = extname(outPath).toLowerCase();
  if (ext !== ".jpg" && ext !== ".jpeg") {
    outPath = outPath.replace(/\.[^.]*$/, "") + ".jpg";
    console.error(`[image-01] 扩展名已修正为 ${outPath}（接口只返回 JPEG）`);
  }

  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, buf);

  const kb = (buf.length / 1024).toFixed(1);
  console.log(`[image-01] OK -> ${outPath}  ${kb} KB  ratio=${ratio}  model=${MODEL}`);
  console.log(
    "[image-01] 记得登记 art/ASSET_MANIFEST.json（path/type/status/source/license/notes）",
  );
}

// 不用 process.exit()：Node 24 上它会在 fetch 的 keep-alive 句柄未释放时触发
// libuv 断言（UV_HANDLE_CLOSING）。设置 exitCode 让事件循环自然退出即可。
main().catch((e) => {
  console.error(`[image-01] ${e.message}`);
  process.exitCode = 1;
});
