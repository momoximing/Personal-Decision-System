import { AsyncLocalStorage } from "node:async_hooks";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { DEFAULT_DB_FILE, isValidDbFilename } from "@/lib/auth";
import type {
  AppSettings,
  BlindSpotProfile,
  ChatSession,
  DecisionCase,
  DecisionRule,
  QualityRating,
  RuleStatus,
} from "@/lib/types";
import { CANONICAL_69_RULES } from "./canonical-rules-seed";

const DATA_DIR = path.resolve(process.cwd(), "data");
const dbCache = new Map<string, DatabaseSync>();
const tenantDbStorage = new AsyncLocalStorage<string>();

export const DEFAULT_APP_SETTINGS: AppSettings = {
  activeProvider: "deepseek",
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

function resolveSafeDbFileName(dbFileName?: string): string {
  const candidate = dbFileName || tenantDbStorage.getStore() || DEFAULT_DB_FILE;
  if (isValidDbFilename(candidate)) {
    return path.basename(candidate);
  }
  return DEFAULT_DB_FILE;
}

/**
 * Runs a handler inside an isolated tenant DB context (`AsyncLocalStorage`),
 * ensuring every downstream DB call targets the exact tenant's `.db` file.
 */
export function runWithTenantDb<T>(
  dbFileName: string,
  fn: () => T | Promise<T>
): T | Promise<T> {
  const safeFile = resolveSafeDbFileName(dbFileName);
  return tenantDbStorage.run(safeFile, fn);
}

export function getCurrentTenantDbFile(): string {
  return resolveSafeDbFileName();
}

/**
 * Multi-tenant SQLite database factory.
 * Caches and returns isolated SQLite connections keyed by filename (e.g. `decision_ledger.db`, `guest_1.db`).
 * Automatically seeds newly created Guest DBs with the 69 canonical rules (`db:init-seeded` logic)
 * and zero personal cases or chat history.
 */
export function getDb(dbFileName?: string): DatabaseSync {
  const safeFile = resolveSafeDbFileName(dbFileName);
  const existing = dbCache.get(safeFile);
  if (existing) return existing;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const dbPath = path.join(DATA_DIR, safeFile);
  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  migrateSchema(db);
  seedInitialData(db);

  dbCache.set(safeFile, db);
  return db;
}

function ensureColumn(
  db: DatabaseSync,
  table: string,
  column: string,
  definition: string
) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{
    name: string;
  }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function migrateSchema(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      file_path TEXT NOT NULL,
      chunk_count INTEGER NOT NULL DEFAULT 0,
      indexed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS book_chunks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id TEXT NOT NULL,
      book_title TEXT NOT NULL,
      chapter TEXT NOT NULL,
      content TEXT NOT NULL,
      FOREIGN KEY(book_id) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS book_chunks_trigram USING fts5(
      chunk_id UNINDEXED,
      content,
      tokenize='trigram'
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS book_chunks_jieba USING fts5(
      chunk_id UNINDEXED,
      tokens,
      tokenize='unicode61'
    );

    CREATE TABLE IF NOT EXISTS cases (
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

    CREATE TABLE IF NOT EXISTS rules (
      id TEXT PRIMARY KEY,
      code TEXT,
      layer INTEGER NOT NULL DEFAULT 4,
      source_kind TEXT NOT NULL DEFAULT '有逐字原话',
      title TEXT NOT NULL,
      one_line TEXT,
      body TEXT NOT NULL,
      source_type TEXT NOT NULL,
      rule_status TEXT NOT NULL DEFAULT '原著已溯源',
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

    CREATE TABLE IF NOT EXISTS blind_spots (
      id TEXT PRIMARY KEY,
      pattern_name TEXT NOT NULL,
      description TEXT NOT NULL,
      occurrences INTEGER NOT NULL DEFAULT 1,
      last_seen_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_sessions (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      audit_state TEXT NOT NULL,
      messages_json TEXT NOT NULL,
      current_card_json TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  ensureColumn(db, "cases", "process_quality", "TEXT");
  ensureColumn(db, "cases", "outcome_quality", "TEXT");
  ensureColumn(db, "rules", "rule_status", "TEXT NOT NULL DEFAULT '原著已溯源'");
  ensureColumn(db, "rules", "code", "TEXT");
  ensureColumn(db, "rules", "one_line", "TEXT");
  ensureColumn(db, "rules", "state", "TEXT NOT NULL DEFAULT '现役'");
  ensureColumn(db, "rules", "chapter", "TEXT");
  ensureColumn(db, "rules", "applies_to", "TEXT");
  ensureColumn(db, "rules", "falsified_when", "TEXT");
  ensureColumn(db, "rules", "trigger_only", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "rules", "layer", "INTEGER NOT NULL DEFAULT 4");
  ensureColumn(db, "rules", "source_kind", "TEXT NOT NULL DEFAULT '有逐字原话'");
  ensureColumn(db, "rules", "unlock_condition", "TEXT");
}

function seedInitialData(db: DatabaseSync) {
  const existingSettings = db
    .prepare("SELECT COUNT(*) as cnt FROM settings")
    .get() as { cnt: number };

  if (existingSettings.cnt === 0) {
    db.prepare("INSERT INTO settings (key, value) VALUES (?, ?)").run(
      "app_settings",
      JSON.stringify(DEFAULT_APP_SETTINGS)
    );
  }

  const existingRules = db
    .prepare("SELECT COUNT(*) as cnt FROM rules")
    .get() as { cnt: number };

  if (existingRules.cnt === 0) {
    // Auto-run db:init-seeded 69 canonical rules for newly created Guest or fresh DBs
    const now = new Date().toISOString();
    const insert = db.prepare(`
      INSERT INTO rules (
        id, code, layer, source_kind, title, one_line, body, source_type,
        rule_status, state, book_ref, chapter, verbatim_quote, applies_to,
        falsified_when, trigger_condition, trigger_only, unlock_condition,
        confidence, case_id, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);

    db.exec("BEGIN TRANSACTION;");
    try {
      for (const r of CANONICAL_69_RULES) {
        insert.run(
          r.id,
          r.code,
          r.layer,
          r.sourceKind,
          r.title,
          r.oneLine,
          r.body,
          r.sourceType,
          r.ruleStatus,
          r.state,
          r.book,
          r.chapter,
          r.quote,
          r.appliesTo,
          r.falsifiedWhen,
          r.triggerCondition,
          r.triggerOnly,
          r.unlockCondition,
          r.confidence,
          now
        );
      }
      db.exec("COMMIT;");
    } catch (err) {
      db.exec("ROLLBACK;");
      throw err;
    }
  }
}

export function getAppSettings(): AppSettings {
  const db = getDb();
  const row = db
    .prepare("SELECT value FROM settings WHERE key = ?")
    .get("app_settings") as { value: string } | undefined;
  if (!row) return DEFAULT_APP_SETTINGS;
  try {
    return { ...DEFAULT_APP_SETTINGS, ...JSON.parse(row.value) };
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export function saveAppSettings(next: AppSettings): AppSettings {
  const db = getDb();
  const existing = getAppSettings();
  // Preserve existing server-side settings without accepting raw secrets if omitted
  const merged: AppSettings = {
    ...DEFAULT_APP_SETTINGS,
    ...next,
    deepseekApiKey: next.deepseekApiKey || existing.deepseekApiKey,
    claudeApiKey: next.claudeApiKey || existing.claudeApiKey,
    geminiApiKey: next.geminiApiKey || existing.geminiApiKey,
  };
  db.prepare(
    `INSERT INTO settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run("app_settings", JSON.stringify(merged));
  return merged;
}

export function listCases(): DecisionCase[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM cases ORDER BY updated_at DESC")
    .all() as Array<{
    id: string;
    title: string;
    summary: string;
    status: "active" | "finalized" | "reviewed" | "refused";
    card_json: string;
    transcript_json: string;
    process_quality: QualityRating;
    outcome_quality: QualityRating;
    created_at: string;
    updated_at: string;
    review_due_at: string;
    reviewed_at: string | null;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    summary: r.summary,
    status: r.status,
    card: JSON.parse(r.card_json),
    transcript: JSON.parse(r.transcript_json),
    processQuality: r.process_quality ?? null,
    outcomeQuality: r.outcome_quality ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
    reviewDueAt: r.review_due_at,
    reviewedAt: r.reviewed_at,
  }));
}

export function listRules(): DecisionRule[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM rules ORDER BY COALESCE(code, id) ASC, created_at DESC")
    .all() as Array<{
    id: string;
    code: string | null;
    layer: number | null;
    source_kind: DecisionRule["sourceKind"] | null;
    title: string;
    one_line: string | null;
    body: string;
    source_type: "system" | "hermes";
    rule_status: RuleStatus;
    state: string | null;
    book_ref: string | null;
    chapter: string | null;
    verbatim_quote: string | null;
    applies_to: string | null;
    falsified_when: string | null;
    trigger_condition: string;
    trigger_only: number | null;
    unlock_condition: string | null;
    confidence: number;
    case_id: string | null;
    created_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    code: r.code,
    layer: (r.layer === 0 || r.layer === 5 ? r.layer : 4) as 0 | 4 | 5,
    sourceKind: r.source_kind || "有逐字原话",
    title: r.title,
    oneLine: r.one_line || r.title,
    body: r.body,
    sourceType: r.source_type,
    ruleStatus: r.rule_status || "原著已溯源",
    state: r.state || "现役",
    bookRef: r.book_ref === "思考，快与慢" ? "思考快与慢" : r.book_ref,
    chapter: r.chapter,
    verbatimQuote: r.verbatim_quote,
    appliesTo: r.applies_to || "",
    falsifiedWhen: r.falsified_when || r.trigger_condition,
    triggerCondition: r.trigger_condition,
    triggerOnly: Boolean(r.trigger_only),
    unlockCondition: r.unlock_condition,
    confidence: r.confidence,
    caseId: r.case_id,
    createdAt: r.created_at,
  }));
}

export function listBlindSpots(): BlindSpotProfile[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM blind_spots ORDER BY occurrences DESC, last_seen_at DESC")
    .all() as Array<{
    id: string;
    pattern_name: string;
    description: string;
    occurrences: number;
    last_seen_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    patternName: r.pattern_name,
    description: r.description,
    occurrences: r.occurrences,
    lastSeenAt: r.last_seen_at,
  }));
}

export function listChatSessions(): ChatSession[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM chat_sessions ORDER BY updated_at DESC LIMIT 30")
    .all() as Array<{
    id: string;
    title: string;
    audit_state: ChatSession["auditState"];
    messages_json: string;
    current_card_json: string | null;
    created_at: string;
    updated_at: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    auditState: r.audit_state,
    messages: JSON.parse(r.messages_json),
    currentCard: r.current_card_json ? JSON.parse(r.current_card_json) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function saveChatSession(session: ChatSession): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO chat_sessions (id, title, audit_state, messages_json, current_card_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      audit_state = excluded.audit_state,
      messages_json = excluded.messages_json,
      current_card_json = excluded.current_card_json,
      updated_at = excluded.updated_at
  `).run(
    session.id,
    session.title,
    session.auditState,
    JSON.stringify(session.messages),
    session.currentCard ? JSON.stringify(session.currentCard) : null,
    session.createdAt,
    session.updatedAt
  );
}
