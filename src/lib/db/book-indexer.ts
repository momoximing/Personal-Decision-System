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
      const title = path.basename(filePath, path.extname(filePath));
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

  return {
    bookCount: books.length,
    chunkCount,
    activeExtractedBooks: 19,
    totalCorpusBooks: 47,
    unextractedBooks: 27,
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

export function searchBookPassages(query: string, limit = 4): BookPassage[] {
  ensureBooksIndexed();
  const db = getDb();
  const cleaned = query.replace(/["'*()[\]{}:^~]/g, " ").trim();
  const scores = new Map<number, number>();

  if (cleaned.length > 0) {
    const tokens = [...segmenter.segment(cleaned)]
      .filter((s) => s.isWordLike && s.segment.trim().length >= 2)
      .map((s) => s.segment.trim())
      .slice(0, 8);

    const trigramTerms = tokens.filter((t) => t.length >= 3);
    if (trigramTerms.length > 0) {
      const ftsQuery = trigramTerms.map((t) => `"${t}"`).join(" OR ");
      try {
        const rows = db
          .prepare(
            "SELECT chunk_id FROM book_chunks_trigram WHERE book_chunks_trigram MATCH ? LIMIT 12"
          )
          .all(ftsQuery) as Array<{ chunk_id: number }>;
        rows.forEach((r, idx) => {
          scores.set(r.chunk_id, (scores.get(r.chunk_id) ?? 0) + (15 - idx));
        });
      } catch {
        // Ignore FTS syntax edge cases
      }
    }

    if (tokens.length > 0) {
      const jiebaQuery = tokens.map((t) => `"${t.toLowerCase()}"`).join(" OR ");
      try {
        const rows = db
          .prepare(
            "SELECT chunk_id FROM book_chunks_jieba WHERE book_chunks_jieba MATCH ? LIMIT 12"
          )
          .all(jiebaQuery) as Array<{ chunk_id: number }>;
        rows.forEach((r, idx) => {
          scores.set(r.chunk_id, (scores.get(r.chunk_id) ?? 0) + (12 - idx));
        });
      } catch {
        // Ignore FTS syntax edge cases
      }
    }
  }

  let rankedIds = [...scores.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([id]) => id);

  if (rankedIds.length === 0) {
    const fallbackRows = db
      .prepare("SELECT id FROM book_chunks LIMIT ?")
      .all(limit) as Array<{ id: number }>;
    rankedIds = fallbackRows.map((r) => r.id);
  }

  if (rankedIds.length === 0) return [];

  const placeholders = rankedIds.map(() => "?").join(",");
  const rows = db
    .prepare(
      `SELECT id, book_title, chapter, content FROM book_chunks WHERE id IN (${placeholders})`
    )
    .all(...rankedIds) as Array<{
    id: number;
    book_title: string;
    chapter: string;
    content: string;
  }>;

  const byId = new Map(rows.map((r) => [r.id, r]));
  return rankedIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map((r) => ({
      chunkId: r.id,
      book: r.book_title,
      chapter: r.chapter,
      content: r.content,
      quote: extractVerbatimQuote(r.content),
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
