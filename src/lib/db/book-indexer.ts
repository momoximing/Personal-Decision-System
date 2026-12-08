import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { BookIndexStats } from "@/lib/types";
import { getAppSettings, getDb } from "./sqlite";

export interface BookPassage {
  chunkId: number;
  book: string;
  chapter: string;
  content: string;
  quote: string;
}

const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });
const CSV_INDEX_PATH = path.resolve(process.cwd(), "data", "BOOKS-INDEX.csv");

function tokenizeForJiebaIndex(text: string): string {
  const tokens: string[] = [];
  for (const seg of segmenter.segment(text)) {
    if (seg.isWordLike) {
      tokens.push(seg.segment.toLowerCase());
    }
  }
  return tokens.join(" ");
}

function parseBookIntoChunks(
  bookTitle: string,
  rawText: string
): Array<{ chapter: string; content: string }> {
  const lines = rawText.replace(/\r\n/g, "\n").split("\n");
  const chunks: Array<{ chapter: string; content: string }> = [];
  let currentChapter = "序言 / 总论";
  let buffer: string[] = [];

  const flush = () => {
    const joined = buffer.join(" ").replace(/\s+/g, " ").trim();
    buffer = [];
    if (joined.length >= 20) {
      if (joined.length <= 450) {
        chunks.push({ chapter: currentChapter, content: joined });
      } else {
        const sentences = joined.split(/(?<=[。！？.!?\n])/);
        let acc = "";
        for (const s of sentences) {
          if ((acc + s).length > 420 && acc.length >= 40) {
            chunks.push({ chapter: currentChapter, content: acc.trim() });
            acc = s;
          } else {
            acc += s;
          }
        }
        if (acc.trim().length >= 20) {
          chunks.push({ chapter: currentChapter, content: acc.trim() });
        }
      }
    }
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
      currentChapter = line.replace(/^#+\s*/, "");
      continue;
    }

    buffer.push(line);
  }
  flush();

  if (chunks.length === 0 && rawText.trim().length >= 20) {
    chunks.push({
      chapter: `${bookTitle} 正文`,
      content: rawText.trim().slice(0, 420),
    });
  }

  return chunks;
}

function collectTxtFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const results: string[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".txt")) {
      results.push(fullPath);
    }
  }
  return results;
}

function writeBooksIndexCsv(
  rows: Array<{
    id: string;
    title: string;
    filePath: string;
    chunkCount: number;
    indexedAt: string;
  }>
) {
  const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const header = "id,title,file_name,chunk_count,indexed_at";
  const lines = rows.map((r) =>
    [
      esc(r.id),
      esc(r.title),
      esc(path.basename(r.filePath)),
      esc(r.chunkCount),
      esc(r.indexedAt),
    ].join(",")
  );
  fs.mkdirSync(path.dirname(CSV_INDEX_PATH), { recursive: true });
  fs.writeFileSync(
    CSV_INDEX_PATH,
    "\uFEFF" + [header, ...lines].join("\n"),
    "utf8"
  );
}

/**
 * 书名无损修正表：来源文件名本身有错字（书库为只读挂载，不能改文件名），
 * 索引与展示时统一纠正。新增错字只加键，不改历史数据。
 */
const BOOK_TITLE_FIXES: Array<[RegExp, string]> = [
  [/思考快与慢/g, "思考，快与慢"],
];

export function normalizeBookTitle(rawTitle: string): string {
  let title = rawTitle;
  for (const [pattern, replacement] of BOOK_TITLE_FIXES) {
    title = title.replace(pattern, replacement);
  }
  return title;
}

export function ensureBooksIndexed(customDirectory?: string): BookIndexStats {
  const db = getDb();
  const countRow = db
    .prepare("SELECT COUNT(*) as cnt FROM book_chunks")
    .get() as { cnt: number };

  if (countRow.cnt > 0 && !customDirectory) {
    return getBookIndexStats();
  }

  return reindexBooks(customDirectory);
}

export function reindexBooks(customDirectory?: string): BookIndexStats {
  const db = getDb();
  const settings = getAppSettings();
  const targetDir = customDirectory || settings.bookDirectory || "D:\\downloads";
  const resolvedDir = path.isAbsolute(targetDir)
    ? targetDir
    : path.resolve(process.cwd(), targetDir);

  const fallbackDir = path.resolve(process.cwd(), "data", "books");

  const seenTitles = new Set<string>();
  const files: string[] = [];

  for (const dir of [resolvedDir, fallbackDir]) {
    for (const filePath of collectTxtFiles(dir)) {
      const base = path.basename(filePath);
      if (!seenTitles.has(base)) {
        seenTitles.add(base);
        files.push(filePath);
      }
    }
  }

  const csvRows: Array<{
    id: string;
    title: string;
    filePath: string;
    chunkCount: number;
    indexedAt: string;
  }> = [];

  db.exec("BEGIN TRANSACTION;");
  try {
    db.exec("DELETE FROM book_chunks_trigram;");
    db.exec("DELETE FROM book_chunks_jieba;");
    db.exec("DELETE FROM book_chunks;");
    db.exec("DELETE FROM books;");

    const insertBook = db.prepare(
      "INSERT INTO books (id, title, file_path, chunk_count, indexed_at) VALUES (?, ?, ?, ?, ?)"
    );
    const insertChunk = db.prepare(
      "INSERT INTO book_chunks (book_id, book_title, chapter, content) VALUES (?, ?, ?, ?)"
    );
    const insertTrigram = db.prepare(
      "INSERT INTO book_chunks_trigram (chunk_id, content) VALUES (?, ?)"
    );
    const insertJieba = db.prepare(
      "INSERT INTO book_chunks_jieba (chunk_id, tokens) VALUES (?, ?)"
    );

    const now = new Date().toISOString();

    for (const filePath of files) {
      let rawText = "";
      try {
        rawText = fs.readFileSync(filePath, "utf8");
      } catch {
        continue;
      }
      const title = normalizeBookTitle(
        path.basename(filePath, path.extname(filePath))
      );
      const bookId = crypto
        .createHash("sha1")
        .update(filePath)
        .digest("hex")
        .slice(0, 12);
      const chunks = parseBookIntoChunks(title, rawText);

      insertBook.run(bookId, title, filePath, chunks.length, now);
      csvRows.push({
        id: bookId,
        title,
        filePath,
        chunkCount: chunks.length,
        indexedAt: now,
      });

      for (const ch of chunks) {
        const res = insertChunk.run(bookId, title, ch.chapter, ch.content);
        const chunkId = Number(res.lastInsertRowid);
        insertTrigram.run(chunkId, ch.content);
        insertJieba.run(chunkId, tokenizeForJiebaIndex(ch.content));
      }
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  writeBooksIndexCsv(csvRows);
  return getBookIndexStats(fs.existsSync(resolvedDir) ? resolvedDir : fallbackDir);
}

/**
 * Ingests a single uploaded .txt book directly into SQLite FTS5 dual-indexes (trigram + word segmentation)
 * and updates data/BOOKS-INDEX.csv without exposing raw book files to the frontend.
 */
export function ingestSingleBookChunks(params: {
  fileName: string;
  rawText: string;
  title: string;
}): {
  bookId: string;
  title: string;
  chunkCount: number;
  firstChunk: string;
} {
  const db = getDb();
  const cleanTitle = params.title.trim() || path.basename(params.fileName, ".txt");
  const bookId = crypto
    .createHash("sha1")
    .update(`${cleanTitle}:${params.fileName}`)
    .digest("hex")
    .slice(0, 12);

  const chunks = parseBookIntoChunks(cleanTitle, params.rawText);
  const now = new Date().toISOString();

  db.exec("BEGIN TRANSACTION;");
  try {
    // Remove previous chunks for the same bookId if re-uploaded
    const oldChunkIds = db
      .prepare("SELECT id FROM book_chunks WHERE book_id = ?")
      .all(bookId) as Array<{ id: number }>;
    for (const row of oldChunkIds) {
      db.prepare("DELETE FROM book_chunks_trigram WHERE chunk_id = ?").run(row.id);
      db.prepare("DELETE FROM book_chunks_jieba WHERE chunk_id = ?").run(row.id);
    }
    db.prepare("DELETE FROM book_chunks WHERE book_id = ?").run(bookId);
    db.prepare("DELETE FROM books WHERE id = ?").run(bookId);

    const insertBook = db.prepare(
      "INSERT INTO books (id, title, file_path, chunk_count, indexed_at) VALUES (?, ?, ?, ?, ?)"
    );
    const insertChunk = db.prepare(
      "INSERT INTO book_chunks (book_id, book_title, chapter, content) VALUES (?, ?, ?, ?)"
    );
    const insertTrigram = db.prepare(
      "INSERT INTO book_chunks_trigram (chunk_id, content) VALUES (?, ?)"
    );
    const insertJieba = db.prepare(
      "INSERT INTO book_chunks_jieba (chunk_id, tokens) VALUES (?, ?)"
    );

    insertBook.run(
      bookId,
      cleanTitle,
      `uploaded://${path.basename(params.fileName)}`,
      chunks.length,
      now
    );

    for (const ch of chunks) {
      const res = insertChunk.run(bookId, cleanTitle, ch.chapter, ch.content);
      const chunkId = Number(res.lastInsertRowid);
      insertTrigram.run(chunkId, ch.content);
      insertJieba.run(chunkId, tokenizeForJiebaIndex(ch.content));
    }

    db.exec("COMMIT;");
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }

  // Refresh BOOKS-INDEX.csv from all indexed books
  const allBooks = db
    .prepare("SELECT id, title, file_path, chunk_count, indexed_at FROM books ORDER BY title ASC")
    .all() as Array<{
    id: string;
    title: string;
    file_path: string;
    chunk_count: number;
    indexed_at: string;
  }>;
  writeBooksIndexCsv(
    allBooks.map((b) => ({
      id: b.id,
      title: b.title,
      filePath: b.file_path,
      chunkCount: b.chunk_count,
      indexedAt: b.indexed_at,
    }))
  );

  return {
    bookId,
    title: cleanTitle,
    chunkCount: chunks.length,
    firstChunk: chunks[0]?.content ?? params.rawText.slice(0, 600),
  };
}

export function getRepresentativeBookChunks(
  bookId: string,
  limit = 8
): Array<{ chapter: string; content: string }> {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT chapter, content FROM book_chunks WHERE book_id = ? ORDER BY id ASC LIMIT ?"
    )
    .all(bookId, limit) as Array<{ chapter: string; content: string }>;
  return rows;
}

export function getBookIndexStats(directoryOverride?: string): BookIndexStats {
  const db = getDb();
  const settings = getAppSettings();
  const books = db
    .prepare(
      "SELECT id, title, file_path, chunk_count, indexed_at FROM books ORDER BY title ASC"
    )
    .all() as Array<{
    id: string;
    title: string;
    file_path: string;
    chunk_count: number;
    indexed_at: string;
  }>;

  const chunkCount = books.reduce((sum, b) => sum + b.chunk_count, 0);

  // 统计一律从 SQLite 实时聚合，不再写死数字（此前 19/47/27 与库内实际 20 本不一致）
  const extractedRows = db
    .prepare(
      "SELECT DISTINCT book_ref FROM rules WHERE source_kind = '有逐字原话' AND book_ref IS NOT NULL AND book_ref <> ''"
    )
    .all() as Array<{ book_ref: string }>;
  const indexedTitles: string[] = books.map((b) => normalizeBookTitle(b.title));
  // 书名可能带作者后缀（如「思考，快与慢-卡尼曼」），按包含关系匹配，避免漏算
  const matchesIndexedBook = (ref: string) =>
    indexedTitles.some(
      (title) => title === ref || title.startsWith(ref) || ref.startsWith(title)
    );
  const extractedBooks = new Set(
    extractedRows
      .map((r) => normalizeBookTitle(r.book_ref))
      .filter((ref) => matchesIndexedBook(ref))
  );
  const totalCorpusBooks = books.length;
  const activeExtractedBooks = Math.min(extractedBooks.size, totalCorpusBooks);

  const missingRows = db
    .prepare(
      "SELECT DISTINCT book_ref FROM rules WHERE source_kind = '有出处但书未获取' AND book_ref IS NOT NULL AND book_ref <> ''"
    )
    .all() as Array<{ book_ref: string }>;
  const missingBooks = missingRows
    .map((r) => r.book_ref)
    .filter((ref) => !matchesIndexedBook(normalizeBookTitle(ref)));

  return {
    bookCount: books.length,
    chunkCount,
    activeExtractedBooks,
    totalCorpusBooks,
    unextractedBooks: totalCorpusBooks - activeExtractedBooks,
    missingBooks,
    // Expose only safe file basenames, never raw server/host file paths or contents
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      filePath: path.basename(b.file_path),
      chunkCount: b.chunk_count,
      indexedAt: b.indexed_at,
    })),
    lastIndexedAt: books[0]?.indexed_at ?? null,
    directory: directoryOverride || settings.bookDirectory,
    csvPath: "data/BOOKS-INDEX.csv",
  };
}

function extractVerbatimQuote(content: string): string {
  const sentences = content
    .split(/(?<=[。！？.!?])/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 15);
  if (sentences.length > 0) {
    return sentences[0].slice(0, 140);
  }
  return content.slice(0, Math.min(140, content.length));
}

/**
 * 书库检索：jieba + trigram 双 FTS5 索引，用 bm25() 排序。
 * 2026-12-08 升级：① 改为 bm25 相关性排序；② 加基础相关度过滤（零命中不返回）；
 * ③ 去掉「零命中就随便取前 N 段」的兜底——那正是把《财务诡计》之类无关书塞进引文的原因；
 * ④ 返回片段单条硬截断 200 字，只给出处与片段，不提供整章/全文导出。
 */
const PASSAGE_SNIPPET_LIMIT = 200;

export function searchBookPassages(query: string, limit = 3): BookPassage[] {
  ensureBooksIndexed();
  const db = getDb();
  const cleaned = query.replace(/["'*()[\]{}:^~]/g, " ").trim();
  if (!cleaned) return [];

  const tokens = [...segmenter.segment(cleaned)]
    .filter((s) => s.isWordLike && s.segment.trim().length >= 2)
    .map((s) => s.segment.trim())
    .slice(0, 8);

  if (tokens.length === 0) return [];

  // chunk_id -> 最优 bm25（该函数返回负值，越小越相关）
  const bestRank = new Map<number, number>();

  const collect = (table: "book_chunks_trigram" | "book_chunks_jieba", ftsQuery: string) => {
    if (!ftsQuery) return;
    try {
      const rows = db
        .prepare(
          `SELECT chunk_id, bm25(${table}) AS rank FROM ${table} WHERE ${table} MATCH ? ORDER BY rank LIMIT 16`
        )
        .all(ftsQuery) as Array<{ chunk_id: number; rank: number }>;
      for (const row of rows) {
        const prev = bestRank.get(row.chunk_id);
        if (prev === undefined || row.rank < prev) bestRank.set(row.chunk_id, row.rank);
      }
    } catch {
      // Ignore FTS syntax edge cases
    }
  };

  const trigramTerms = tokens.filter((t) => t.length >= 3);
  if (trigramTerms.length > 0) {
    collect(
      "book_chunks_trigram",
      trigramTerms.map((t) => `"${t}"`).join(" OR ")
    );
  }
  collect(
    "book_chunks_jieba",
    tokens.map((t) => `"${t.toLowerCase()}"`).join(" OR ")
  );

  if (bestRank.size === 0) return [];

  const ids = [...bestRank.keys()];
  const placeholders = ids.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT id, book_title, chapter, content FROM book_chunks WHERE id IN (${placeholders})`
    )
    .all(...ids) as Array<{
    id: number;
    book_title: string;
    chapter: string;
    content: string;
  }>;

  // 基础相关度过滤：正文里至少要命中一个检索词；检索词 ≥3 个时要求命中 ≥2 个
  const minHits = tokens.length >= 3 ? 2 : 1;
  const scored = rows
    .map((r) => {
      const haystack = r.content.toLowerCase();
      const hits = tokens.filter((t) => haystack.includes(t.toLowerCase())).length;
      return { row: r, hits, rank: bestRank.get(r.id) ?? 0 };
    })
    .filter((x) => x.hits >= minHits)
    .sort((a, b) => (b.hits - a.hits) || (a.rank - b.rank))
    .slice(0, limit);

  if (scored.length === 0) return [];

  return scored.map(({ row }) => ({
    chunkId: row.id,
    book: row.book_title,
    chapter: row.chapter,
    content: row.content.slice(0, PASSAGE_SNIPPET_LIMIT),
    quote: extractVerbatimQuote(row.content).slice(0, PASSAGE_SNIPPET_LIMIT),
  }));
}

export function verifyVerbatimQuoteInDb(
  proposedQuote: string
): { book: string; chapter: string } | null {
  const db = getDb();
  const normalized = proposedQuote.trim();
  if (normalized.length < 15) return null;

  const probe = normalized.slice(0, Math.min(28, normalized.length));
  const exact = db
    .prepare(
      "SELECT book_title, chapter FROM book_chunks WHERE instr(content, ?) > 0 LIMIT 1"
    )
    .get(probe) as { book_title: string; chapter: string } | undefined;

  if (!exact) return null;
  return { book: exact.book_title, chapter: exact.chapter };
}
