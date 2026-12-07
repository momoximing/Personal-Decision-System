import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const TARGET_DIR = process.argv[2] || "D:\\downloads";
const DB_PATH = path.resolve(process.cwd(), "data", "decision_ledger.db");

function sanitizeFilename(name) {
  return name
    .replace(/[《》<>:"/\\|?*\r\n]/g, "")
    .replace(/\s+/g, "_")
    .trim()
    .slice(0, 48);
}

function isMessyFilename(baseName) {
  return (
    /^deepseek_text_/i.test(baseName) ||
    /^[a-f0-9_-]{16,}$/i.test(baseName) ||
    /^document/i.test(baseName) ||
    /^\d{6,}/.test(baseName)
  );
}

function loadLlmConfig() {
  let dbSettings = {};
  if (fs.existsSync(DB_PATH)) {
    try {
      const db = new DatabaseSync(DB_PATH);
      const row = db
        .prepare("SELECT value FROM settings WHERE key = 'app_settings'")
        .get();
      if (row?.value) dbSettings = JSON.parse(row.value);
    } catch {
      // ignore
    }
  }

  const deepseekKey =
    dbSettings.deepseekApiKey || process.env.DEEPSEEK_API_KEY || "";
  const claudeKey =
    dbSettings.claudeApiKey || process.env.ANTHROPIC_API_KEY || "";
  const geminiKey =
    dbSettings.geminiApiKey || process.env.GEMINI_API_KEY || "";

  if (deepseekKey) {
    return {
      provider: "deepseek",
      key: deepseekKey,
      endpoint:
        dbSettings.deepseekEndpoint ||
        "https://api.deepseek.com/v1/chat/completions",
      model: dbSettings.deepseekModel || "deepseek-chat",
    };
  }
  if (claudeKey) {
    return {
      provider: "claude",
      key: claudeKey,
      endpoint:
        dbSettings.claudeEndpoint || "https://api.anthropic.com/v1/messages",
      model: dbSettings.claudeModel || "claude-sonnet-4-5",
    };
  }
  if (geminiKey) {
    return {
      provider: "gemini",
      key: geminiKey,
      endpoint:
        dbSettings.geminiEndpoint ||
        "https://generativelanguage.googleapis.com/v1beta/models",
      model: dbSettings.geminiModel || "gemini-2.5-flash",
    };
  }
  return null;
}

async function identifyTitleWithLlm(llm, excerpt, currentName) {
  const prompt = `请根据以下文本前500字，识别它的真实书名或简洁中文文档标题（不含《》和扩展名，不超过24字）。只输出标题本身：\n\n原文件名：${currentName}\n\n内容节选：\n${excerpt}`;

  if (llm.provider === "deepseek") {
    const res = await fetch(llm.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${llm.key}`,
      },
      body: JSON.stringify({
        model: llm.model,
        messages: [{ role: "user", content: prompt }],
        temperature: 0.1,
      }),
    });
    if (!res.ok) throw new Error(`DeepSeek ${res.status}`);
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() || null;
  }

  if (llm.provider === "claude") {
    const res = await fetch(llm.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": llm.key,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: llm.model,
        max_tokens: 64,
        messages: [{ role: "user", content: prompt }],
      }),
    });
    if (!res.ok) throw new Error(`Claude ${res.status}`);
    const data = await res.json();
    return data.content?.[0]?.text?.trim() || null;
  }

  if (llm.provider === "gemini") {
    const url = `${llm.endpoint.replace(/\/$/, "")}/${llm.model}:generateContent?key=${encodeURIComponent(llm.key)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
    });
    if (!res.ok) throw new Error(`Gemini ${res.status}`);
    const data = await res.json();
    return data.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
  }

  return null;
}

function inferTitleFromContent(excerpt, baseName) {
  if (/长难句精读/.test(excerpt) && /逻辑推理/.test(excerpt)) {
    return "长难句精读与逻辑推理训练日程";
  }
  const firstMeaningful = excerpt
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l.length >= 4 && !/^[=═\-_]+$/.test(l) && !/^时段\s/.test(l));
  return firstMeaningful ? firstMeaningful.slice(0, 24) : baseName;
}

async function main() {
  if (!fs.existsSync(TARGET_DIR)) {
    console.error(`Target directory does not exist: ${TARGET_DIR}`);
    process.exit(1);
  }

  const llm = loadLlmConfig();
  console.log(
    llm
      ? `Using configured LLM (${llm.provider}) for book title identification.`
      : "No external LLM API key configured; falling back to content-based title extraction for messy filenames."
  );

  const files = fs
    .readdirSync(TARGET_DIR, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith(".txt"))
    .map((d) => d.name);

  let renamedCount = 0;

  for (const fileName of files) {
    const fullPath = path.join(TARGET_DIR, fileName);
    const baseName = path.basename(fileName, ".txt");
    const raw = fs.readFileSync(fullPath, "utf8");
    const excerpt = raw.slice(0, 500);

    let targetBase = baseName;

    if (llm) {
      try {
        const identified = await identifyTitleWithLlm(llm, excerpt, baseName);
        if (identified) {
          targetBase = sanitizeFilename(identified);
        }
      } catch (err) {
        console.warn(`LLM failed for ${fileName}: ${err.message}`);
        if (isMessyFilename(baseName)) {
          targetBase = sanitizeFilename(inferTitleFromContent(excerpt, baseName));
        }
      }
    } else if (isMessyFilename(baseName)) {
      targetBase = sanitizeFilename(inferTitleFromContent(excerpt, baseName));
    }

    if (targetBase && targetBase !== baseName) {
      const targetName = `${targetBase}.txt`;
      const targetPath = path.join(TARGET_DIR, targetName);
      if (!fs.existsSync(targetPath)) {
        fs.renameSync(fullPath, targetPath);
        console.log(`Renamed: ${fileName} -> ${targetName}`);
        renamedCount += 1;
      } else {
        console.log(`Skipped rename (target exists): ${fileName} -> ${targetName}`);
      }
    } else {
      console.log(`Kept clean filename: ${fileName}`);
    }
  }

  console.log(`Renamed ${renamedCount} file(s). Rebuilding FTS5 index and BOOKS-INDEX.csv...`);
  execFileSync(
    process.execPath,
    [path.resolve(process.cwd(), "scripts", "migrate-books.mjs"), TARGET_DIR],
    { stdio: "inherit" }
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
