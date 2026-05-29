#!/usr/bin/env node
/**
 * 阿里云百炼 - 万相文生图脚本
 * 模型: wanx2.1-t2i-turbo（免费额度 500 张）
 * 零依赖，使用 Node.js 内置 fetch
 */

const fs = require("fs");
const path = require("path");

// 技能目录（脚本在 scripts/ 下，上级是技能根目录）
const SKILL_DIR = path.resolve(__dirname, "..");
// 图片输出到当前工作目录的 output/
const OUTPUT_DIR = path.join(process.cwd(), "output");

// ========== 配置 ==========

const DEFAULT_MODEL = "wanx2.1-t2i-turbo";
const API_BASE = "https://dashscope.aliyuncs.com/api/v1";

// 宽高比 → 万相 size 映射
const ASPECT_TO_SIZE = {
  "1:1": "1024*1024",
  "16:9": "1280*720",
  "9:16": "720*1280",
  "4:3": "1024*768",
  "3:4": "768*1024",
  "3:2": "1152*768",
  "2:3": "768*1152",
};

// ========== 工具函数 ==========

function loadEnvFile() {
  const home = process.env["HOME"] || process.env["USERPROFILE"] || "";
  // 按优先级查找 .env：当前目录 → 技能目录 → HOME/.claude/skills/nano-banana
  const candidates = [
    path.join(process.cwd(), ".env"),
    path.join(SKILL_DIR, ".env"),
    path.join(home, ".claude", "skills", "nano-banana", ".env"),
  ];
  const envPath = candidates.find((p) => fs.existsSync(p));
  if (!envPath) return;

  const content = fs.readFileSync(envPath, "utf-8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    value = value.replace(/^["']|["']$/g, "");
    if (key && value && !process.env[key]) {
      process.env[key] = value;
    }
  }
}

function checkApiKey() {
  const apiKey = process.env["DASHSCOPE_API_KEY"];
  if (!apiKey) {
    console.log("=".repeat(50));
    console.log("❌ 未找到 DASHSCOPE_API_KEY 环境变量！");
    console.log("=".repeat(50));
    console.log("");
    console.log("请按以下步骤获取 API Key（新用户免费 500 张）：");
    console.log("  1. 浏览器打开: https://bailian.console.aliyun.com/");
    console.log("  2. 进入「模型广场」→ 找到 wanx2.1-t2i-turbo");
    console.log("  3. 点击「API 调用」→ 创建 API Key");
    console.log("  4. 复制 Key 并写入项目 .env 文件:");
    console.log("     DASHSCOPE_API_KEY=你的Key");
    console.log("");
    console.log("  或直接访问: https://bailian.console.aliyun.com/#/api-key");
    console.log("");
    return null;
  }
  return apiKey;
}

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.length === 0 || args[0] === "--help" || args[0] === "-h") {
    console.log("万相文生图工具 (wanx2.1-t2i-turbo)\n");
    console.log("用法: node scripts/generate.js <提示词> [选项]\n");
    console.log("选项:");
    console.log("  --aspect-ratio <比例>   宽高比 (默认: 1:1)");
    console.log("                          可选: 1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3");
    console.log("  --size <宽*高>          直接指定尺寸，如 1024*1024（覆盖宽高比）");
    console.log("  --count, -n <数量>      生成数量 1-4 (默认: 1)");
    console.log("  --seed <数字>           随机种子，相同种子可复现结果");
    console.log("  --negative <文本>       反向提示词（不要出现的内容）");
    console.log("  --no-extend             关闭提示词自动扩展");
    console.log("  --model <模型名>        模型 (默认: wanx2.1-t2i-turbo)");
    console.log("\n示例:");
    console.log('  node scripts/generate.js "一只可爱的橘猫坐在窗台上"');
    console.log('  node scripts/generate.js "赛博朋克城市" --aspect-ratio 16:9');
    console.log('  node scripts/generate.js "极简海报" --size 720*1280 --count 2');
    process.exit(0);
  }

  const prompt = args[0];
  let aspectRatio = "1:1";
  let size = null;
  let count = 1;
  let seed = null;
  let negativePrompt = null;
  let promptExtend = true;
  let model = null;

  for (let i = 1; i < args.length; i++) {
    switch (args[i]) {
      case "--aspect-ratio":
        if (args[i + 1]) aspectRatio = args[++i];
        break;
      case "--size":
        if (args[i + 1]) size = args[++i];
        break;
      case "--count":
      case "-n":
        if (args[i + 1]) count = Math.min(4, Math.max(1, parseInt(args[++i], 10) || 1));
        break;
      case "--seed":
        if (args[i + 1]) seed = parseInt(args[++i], 10) || null;
        break;
      case "--negative":
        if (args[i + 1]) negativePrompt = args[++i];
        break;
      case "--no-extend":
        promptExtend = false;
        break;
      case "--model":
        if (args[i + 1]) model = args[++i];
        break;
    }
  }

  return { prompt, aspectRatio, size, count, seed, negativePrompt, promptExtend, model };
}

// ========== 调用万相 API（异步任务模式）==========

async function submitTask(prompt, apiKey, opts = {}) {
  const model = opts.model || DEFAULT_MODEL;
  const size = opts.size || ASPECT_TO_SIZE[opts.aspectRatio] || "1024*1024";

  console.log(`🎨 模型: ${model}`);
  console.log(`📝 提示词: ${prompt}`);
  console.log(`📐 尺寸: ${size}`);
  console.log(`🔢 数量: ${opts.count || 1}`);
  if (opts.seed) console.log(`🎲 种子: ${opts.seed}`);
  if (opts.negativePrompt) console.log(`🚫 负向词: ${opts.negativePrompt}`);
  console.log("");

  const body = {
    model: model,
    input: {
      prompt: prompt,
      negative_prompt: opts.negativePrompt || undefined,
    },
    parameters: {
      size: size,
      n: opts.count || 1,
      seed: opts.seed ?? undefined,
      prompt_extend: opts.promptExtend !== false,
    },
  };

  // 清除 undefined 字段
  if (!body.input.negative_prompt) delete body.input.negative_prompt;
  if (body.parameters.seed === undefined) delete body.parameters.seed;

  console.log("⏳ 正在提交生成任务...");

  let response;
  try {
    response = await fetch(`${API_BASE}/services/aigc/text2image/image-synthesis`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "X-DashScope-Async": "enable",
      },
      body: JSON.stringify(body),
    });
  } catch (err) {
    console.error(`❌ 网络请求失败: ${err.message}`);
    console.error("💡 请检查网络连接，确保能访问 dashscope.aliyuncs.com");
    return null;
  }

  const data = await response.json();

  if (!response.ok) {
    console.error(`❌ API 返回错误 (${response.status}):`);
    console.error(JSON.stringify(data, null, 2).slice(0, 500));
    return null;
  }

  const taskId = data.output?.task_id;
  const taskStatus = data.output?.task_status;

  if (!taskId) {
    console.error("❌ 未获取到任务 ID");
    console.error(JSON.stringify(data, null, 2).slice(0, 500));
    return null;
  }

  console.log(`📋 任务 ID: ${taskId}`);
  console.log(`📊 状态: ${taskStatus}`);
  return taskId;
}

async function pollTask(taskId, apiKey) {
  const maxAttempts = 90; // 最多等 3 分钟
  let lastStatus = "";

  for (let i = 0; i < maxAttempts; i++) {
    await sleep(2000); // 每 2 秒查一次

    let response;
    try {
      response = await fetch(`${API_BASE}/tasks/${taskId}`, {
        headers: { "Authorization": `Bearer ${apiKey}` },
      });
    } catch (err) {
      // 网络抖动，重试
      continue;
    }

    if (!response.ok) continue;

    const data = await response.json();
    const status = data.output?.task_status;

    if (status !== lastStatus) {
      console.log(`📊 状态更新: ${status}`);
      lastStatus = status;
    }

    if (status === "SUCCEEDED") {
      return data.output;
    }

    if (status === "FAILED") {
      console.error(`❌ 任务失败: ${data.output?.message || "未知错误"}`);
      return null;
    }

    if (status === "CANCELED") {
      console.error("❌ 任务已被取消");
      return null;
    }

    // PENDING / RUNNING → 继续等
  }

  console.error(`❌ 任务超时（等待超过 ${maxAttempts * 2} 秒）`);
  return null;
}

async function downloadImages(output, taskId) {
  const results = output.results || [];
  if (results.length === 0) {
    console.error("❌ 任务成功但无图片结果");
    return [];
  }

  const savedPaths = [];

  for (let i = 0; i < results.length; i++) {
    const url = results[i].url;
    if (!url) continue;

    console.log(`📥 正在下载图片 ${i + 1}/${results.length}...`);

    let imageResponse;
    try {
      imageResponse = await fetch(url);
    } catch (err) {
      console.error(`❌ 下载失败 (第 ${i + 1} 张): ${err.message}`);
      continue;
    }

    if (!imageResponse.ok) {
      console.error(`❌ 下载失败 (第 ${i + 1} 张): HTTP ${imageResponse.status}`);
      continue;
    }

    const buffer = Buffer.from(await imageResponse.arrayBuffer());

    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const seq = results.length > 1 ? `_${i + 1}` : "";
    const filename = `wanx_${timestamp}${seq}.png`;
    const outputPath = path.join(OUTPUT_DIR, filename);

    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    fs.writeFileSync(outputPath, buffer);

    const fileSizeKB = (buffer.length / 1024).toFixed(1);
    console.log(`✅ 第 ${i + 1} 张已保存: ${filename} (${fileSizeKB} KB)`);
    savedPaths.push(outputPath);
  }

  return savedPaths;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ========== 核心流程 ==========

async function generateImage(prompt, apiKey, opts = {}) {
  // 1. 提交异步任务
  const taskId = await submitTask(prompt, apiKey, opts);
  if (!taskId) return null;

  // 2. 轮询等待完成
  console.log("⏳ 正在等待生成完成...");
  const output = await pollTask(taskId, apiKey);
  if (!output) return null;

  // 3. 下载图片
  const savedPaths = await downloadImages(output, taskId);

  if (savedPaths.length > 0) {
    console.log("");
    console.log("=".repeat(50));
    console.log(`🎉 全部完成！共生成 ${savedPaths.length} 张图片`);
    savedPaths.forEach((p) => console.log(`📁 ${p}`));
    console.log("=".repeat(50));
  }

  return savedPaths;
}

// ========== 主函数 ==========

async function main() {
  loadEnvFile();

  const args = parseArgs();
  const apiKey = checkApiKey();
  if (!apiKey) process.exit(1);

  const savedPaths = await generateImage(args.prompt, apiKey, {
    aspectRatio: args.aspectRatio,
    size: args.size,
    count: args.count,
    seed: args.seed,
    negativePrompt: args.negativePrompt,
    promptExtend: args.promptExtend,
    model: args.model,
  });

  if (savedPaths && savedPaths.length > 0) {
    // 打开输出目录
    try {
      const { exec } = require("child_process");
      exec(`start "" "${OUTPUT_DIR}"`);
    } catch (err) {
      // 忽略
    }
  }

  process.exit(savedPaths && savedPaths.length > 0 ? 0 : 1);
}

main().catch((err) => {
  console.error("发生未预期的错误:", err.message);
  process.exit(1);
});
