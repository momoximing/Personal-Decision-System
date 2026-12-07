import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";

const TARGET_DIR = process.argv[2] || "D:\\downloads";
const FALLBACK_DIR = path.resolve(process.cwd(), "data", "books");
const DB_PATH = path.resolve(process.cwd(), "data", "decision_ledger.db");
const CSV_PATH = path.resolve(process.cwd(), "data", "BOOKS-INDEX.csv");

const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });

function tokenize(text) {
  const tokens = [];
  for (const seg of segmenter.segment(text)) {
    if (seg.isWordLike) tokens.push(seg.segment.toLowerCase());
  }
  return tokens.join(" ");
}

function parseChunks(bookTitle, rawText) {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const chunks = [];
  let chapter = "序言 / 总论";
  let buf = [];

  const flush = () => {
    const joined = buf.join(" ").replace(/\s+/g, " ").trim();
    buf = [];
    if (joined.length < 20) return;
    if (joined.length <= 450) {
      chunks.push({ chapter, content: joined });
      return;
    }
    const sentences = joined.split(/(?<=[。！？.!?\n])/);
    let acc = "";
    for (const s of sentences) {
      if ((acc + s).length > 420 && acc.length >= 40) {
        chunks.push({ chapter, content: acc.trim() });
        acc = s;
      } else {
        acc += s;
      }
    }
    if (acc.trim().length >= 20) chunks.push({ chapter, content: acc.trim() });
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    if (
      /^(第[一二三四五六七八九十百0-9]+[章节篇部讲]|Chapter\s+\d+|CHAPTER\s+\d+|#+\s+)/i.test(
        line
      ) &&
      line.length <= 64
    ) {
      flush();
      chapter = line.replace(/^#+\s*/, "");
      continue;
    }
    buf.push(line);
  }
  flush();

  if (chunks.length === 0 && rawText.trim().length >= 20) {
    chunks.push({ chapter: `${bookTitle} 正文`, content: rawText.trim().slice(0, 420) });
  }
  return chunks;
}

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = new DatabaseSync(DB_PATH);
db.exec("PRAGMA journal_mode = WAL;");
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
    content TEXT NOT NULL
  );
  CREATE VIRTUAL TABLE IF NOT EXISTS book_chunks_trigram USING fts5(chunk_id UNINDEXED, content, tokenize='trigram');
  CREATE VIRTUAL TABLE IF NOT EXISTS book_chunks_jieba USING fts5(chunk_id UNINDEXED, tokens, tokenize='unicode61');
`);

const seen = new Set();
const files = [];
for (const dir of [TARGET_DIR, FALLBACK_DIR]) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".txt")) {
      if (!seen.has(entry.name)) {
        seen.add(entry.name);
        files.push(path.join(dir, entry.name));
      }
    }
  }
}

db.exec("BEGIN TRANSACTION;");
db.exec("DELETE FROM book_chunks_trigram;");
db.exec("DELETE FROM book_chunks_jieba;");
db.exec("DELETE FROM book_chunks;");
db.exec("DELETE FROM books;");

const insertBook = db.prepare("INSERT INTO books (id, title, file_path, chunk_count, indexed_at) VALUES (?, ?, ?, ?, ?)");
const insertChunk = db.prepare("INSERT INTO book_chunks (book_id, book_title, chapter, content) VALUES (?, ?, ?, ?)");
const insertTri = db.prepare("INSERT INTO book_chunks_trigram (chunk_id, content) VALUES (?, ?)");
const insertJie = db.prepare("INSERT INTO book_chunks_jieba (chunk_id, tokens) VALUES (?, ?)");

const now = new Date().toISOString();
const csvRows = [];
let totalChunks = 0;

for (const filePath of files) {
  const title = path.basename(filePath, path.extname(filePath));
  const id = crypto.createHash("sha1").update(filePath).digest("hex").slice(0, 12);
  const raw = fs.readFileSync(filePath, "utf8");
  const chunks = parseChunks(title, raw);

  insertBook.run(id, title, filePath, chunks.length, now);
  csvRows.push({ id, title, fileName: path.basename(filePath), chunkCount: chunks.length, indexedAt: now });
  totalChunks += chunks.length;

  for (const ch of chunks) {
    const res = insertChunk.run(id, title, ch.chapter, ch.content);
    const chunkId = Number(res.lastInsertRowid);
    insertTri.run(chunkId, ch.content);
    insertJie.run(chunkId, tokenize(ch.content));
  }
}
db.exec("COMMIT;");

const esc = (v) => `"${String(v).replace(/"/g, '""')}"`;
const csvContent =
  "\uFEFF" +
  [
    "id,title,file_name,chunk_count,indexed_at",
    ...csvRows.map((r) => [esc(r.id), esc(r.title), esc(r.fileName), esc(r.chunkCount), esc(r.indexedAt)].join(",")),
  ].join("\n");
fs.writeFileSync(CSV_PATH, csvContent, "utf8");

console.log(`Migrated ${files.length} books (${totalChunks} chunks) from ${TARGET_DIR} + fallback.`);
console.log(`Updated ${CSV_PATH}`);
