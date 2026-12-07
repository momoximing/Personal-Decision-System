import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA_DIR = path.resolve(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "decision_ledger.db");

const DEFAULT_SETTINGS = {
  activeProvider: "local-auditor",
  deepseekApiKey: "",
  deepseekEndpoint: "https://api.deepseek.com/v1/chat/completions",
  deepseekModel: "deepseek-chat",
  claudeApiKey: "",
  claudeEndpoint: "https://api.anthropic.com/v1/messages",
  claudeModel: "claude-sonnet-4-5",
  geminiApiKey: "",
  geminiEndpoint: "https://generativelanguage.googleapis.com/v1beta/models",
  geminiModel: "gemini-2.5-flash",
  mcpEndpoint: "/api/mcp",
  bookDirectory: "./data/books",
};

const MANDATORY_FLOW_RULES = [
  {
    code: "R-055",
    layer: 0,
    oneLine: "任何不可逆或对外承诺的决定，事前写下退出条件与触发点，到期无变化就执行",
    chapter: "Layer 0 流程规则·退出线",
    appliesTo: "T5、T7",
    falsifiedWhen: "完全可逆且无外部承诺的纯探索动作",
  },
  {
    code: "R-063",
    layer: 0,
    oneLine: "先分辨当前卡住是「状态问题」还是「能力问题」，状态差时不准自我否定或做大决定",
    chapter: "Layer 0 流程规则·状态分辨",
    appliesTo: "S1",
    falsifiedWhen: "连续睡眠正常且冷静期已满 48 小时",
  },
  {
    code: "R-064",
    layer: 0,
    oneLine: "低谷执行协议：精力跌破底线时自动降级为机械最小动作，先保底座再谈扩张",
    chapter: "Layer 0 流程规则·低谷协议",
    appliesTo: "S1、S2",
    falsifiedWhen: "精力与睡眠恢复至正常基线",
  },
  {
    code: "R-065",
    layer: 5,
    oneLine: "Tier 2+ 必须有 ≥2 条逐字原话（≥15字）；核验失败降级为推断并声明「本回答无逐字原话，属推断」",
    chapter: "Layer 5 系统校验门·R-065",
    appliesTo: "元/全类",
    falsifiedWhen: "Tier 1 轻决策可放宽至 ≥1 条原话",
  },
  {
    code: "R-066",
    layer: 5,
    oneLine: "未知变量必须 ≥3 项，且每项必须给出明确正反翻转方向（If A / If B）",
    chapter: "Layer 5 系统校验门·R-066",
    appliesTo: "元/全类",
    falsifiedWhen: "T7 禁令拒绝卡直接终止推演",
  },
  {
    code: "R-067",
    layer: 5,
    oneLine: "单次最多引用 2 个概念，且每个概念必须绑定可观测变量（禁止空洞术语堆砌）",
    chapter: "Layer 5 系统校验门·R-067",
    appliesTo: "元/全类",
    falsifiedWhen: "无例外",
  },
  {
    code: "R-068",
    layer: 5,
    oneLine: "必须写出 1–3 条 72 小时内可观测的证伪信号，防止事后合理化",
    chapter: "Layer 5 系统校验门·R-068",
    appliesTo: "元/全类",
    falsifiedWhen: "长期不可逆决定需同步延长并设阶段检查点",
  },
  {
    code: "R-069",
    layer: 5,
    oneLine: "输出必须严格遵循 10 段式结构顺序（含顶部 R/E/F 门与前置暂停卡）",
    chapter: "Layer 5 系统校验门·R-069",
    appliesTo: "元/全类",
    falsifiedWhen: "T7 禁令拒绝卡直接输出拒绝声明",
  },
];

export function resetFreshDatabase() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  for (const suffix of ["", "-wal", "-shm", "-journal"]) {
    const p = `${DB_PATH}${suffix}`;
    if (fs.existsSync(p)) fs.unlinkSync(p);
  }

  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  db.exec(`
    CREATE TABLE books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      indexed_at TEXT NOT NULL
    );

    CREATE TABLE book_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL,
      book_title TEXT NOT NULL,
      chapter TEXT NOT NULL,
      content TEXT NOT NULL,
      FOREIGN KEY(book_id) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE VIRTUAL TABLE book_chunks_trigram USING fts5(
      chunk_id UNINDEXED,
      content,
      tokenize='trigram'
    );

    CREATE VIRTUAL TABLE book_chunks_jieba USING fts5(
      chunk_id UNINDEXED,
      tokens,
      tokenize='unicode61'
    );

    CREATE TABLE cases (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      summary TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'finalized',
      card_json TEXT NOT NULL,
      transcript_json TEXT NOT NULL,
      process_quality TEXT,
      outcome_quality TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      review_due_at TEXT NOT NULL,
      reviewed_at TEXT
    );

    CREATE TABLE rules (
      id TEXT PRIMARY KEY,
      code TEXT,
      layer INTEGER NOT NULL DEFAULT 4,
      source_kind TEXT NOT NULL DEFAULT '有逐字原话',
      title TEXT NOT NULL,
      one_line TEXT,
      body TEXT NOT NULL,
      source_type TEXT NOT NULL,
      rule_status TEXT NOT NULL DEFAULT '已验证有效',
      state TEXT NOT NULL DEFAULT '现役',
      book_ref TEXT,
      chapter TEXT,
      verbatim_quote TEXT,
      applies_to TEXT,
      falsified_when TEXT,
      trigger_condition TEXT NOT NULL,
      trigger_only INTEGER NOT NULL DEFAULT 0,
      unlock_condition TEXT,
      confidence REAL NOT NULL DEFAULT 0.9,
      case_id TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE blind_spots (
      id TEXT PRIMARY KEY,
      pattern_name TEXT NOT NULL,
      description TEXT NOT NULL,
      occurrences INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL
    );

    CREATE TABLE chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      audit_state TEXT NOT NULL,
      messages_json TEXT NOT NULL,
      current_card_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(
    "app_settings",
    JSON.stringify(DEFAULT_SETTINGS)
  );

  return db;
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, "/")}`) {
  const db = resetFreshDatabase();
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO rules (
      id, code, layer, source_kind, title, one_line, body, source_type,
      rule_status, state, book_ref, chapter, verbatim_quote, applies_to,
      falsified_when, trigger_condition, trigger_only, unlock_condition,
      confidence, case_id, created_at
    )
    VALUES (?, ?, ?, '无原话·流程规则', ?, ?, ?, 'system', '已验证有效', '现役', NULL, ?, NULL, ?, ?, ?, 0, NULL, 1.0, NULL, ?)
  `);

  db.exec("BEGIN TRANSACTION;");
  for (const r of MANDATORY_FLOW_RULES) {
    insert.run(
      `flow-${r.code.toLowerCase()}`,
      r.code,
      r.layer,
      `${r.code} ${r.oneLine}`,
      r.oneLine,
      `${r.oneLine}（适用：${r.appliesTo}；失效条件：${r.falsifiedWhen}）`,
      r.chapter,
      r.appliesTo,
      r.falsifiedWhen,
      `适用：${r.appliesTo} | 失效：${r.falsifiedWhen}`,
      now
    );
  }
  db.exec("COMMIT;");

  const cnt = db.prepare("SELECT COUNT(*) as c FROM rules").get().c;
  db.close();
  console.log(`Initialized EMPTY framework DB with ${cnt} mandatory system flow rules (R-055, R-063..R-069).`);
}
