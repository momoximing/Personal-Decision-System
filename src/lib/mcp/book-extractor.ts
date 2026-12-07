import { callConfiguredLlm } from "@/lib/mcp/router";
import { getRepresentativeBookChunks } from "@/lib/db/book-indexer";
import { getDb } from "@/lib/db/sqlite";

export interface ExtractedRuleCandidate {
  oneLine: string;
  book: string;
  chapter: string;
  quote: string;
  appliesTo: string;
  falsifiedWhen: string;
}

function sanitizeBookTitle(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/[《》<>:"/\\|?*\r\n]/g, "")
    .replace(/^书名[:：]\s*/i, "")
    .trim();
  return cleaned.length >= 2 ? cleaned.slice(0, 40) : fallback;
}

function inferTitleHeuristic(firstChunk: string, fileName: string): string {
  const base = fileName.replace(/\.txt$/i, "").trim();
  const lines = firstChunk
    .split(/[\r\n]+/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 2 && l.length <= 36);
  const bookMatch = firstChunk.match(/《([^》]{2,30})》/);
  if (bookMatch?.[1]) return bookMatch[1].trim();
  if (!/^(deepseek|doc|file|upload|temp|\d{6,})/i.test(base) && base.length >= 2) {
    return base;
  }
  return lines[0] || base || "未命名书籍";
}

/**
 * Step 2 of Real-Time Ingestion: Recognizes the true book title from the first chunk via MCP LLM.
 */
export async function recognizeBookTitleViaMcp(
  firstChunk: string,
  fileName: string
): Promise<{ title: string; source: "mcp-llm" | "heuristic" }> {
  const fallback = inferTitleHeuristic(firstChunk, fileName);

  try {
    const llmReply = await callConfiguredLlm([
      {
        role: "system",
        content:
          "你是书籍编目助手。请根据文本开头片段识别其真实书名（不含《》与文件后缀，不超过30字）。只输出书名本身，不要任何解释。",
      },
      {
        role: "user",
        content: `文件名：${fileName}\n\n首段内容：\n${firstChunk.slice(0, 700)}`,
      },
    ]);

    if (llmReply && llmReply.trim().length >= 2) {
      return {
        title: sanitizeBookTitle(llmReply, fallback),
        source: "mcp-llm",
      };
    }
  } catch {
    // Fall back to deterministic heuristic if external LLM call fails
  }

  return { title: fallback, source: "heuristic" };
}

function findMatchingQuoteInChunks(
  proposed: string,
  chunks: Array<{ chapter: string; content: string }>
): { chapter: string; quote: string } | null {
  const norm = proposed.trim();
  if (norm.length < 15) return null;
  const probe = norm.slice(0, Math.min(20, norm.length));
  for (const ch of chunks) {
    if (ch.content.includes(probe)) {
      return { chapter: ch.chapter, quote: norm };
    }
  }
  return null;
}

function extractHeuristicCandidates(
  bookTitle: string,
  chunks: Array<{ chapter: string; content: string }>,
  maxRules: number
): ExtractedRuleCandidate[] {
  const candidates: ExtractedRuleCandidate[] = [];
  for (const ch of chunks) {
    if (candidates.length >= maxRules) break;
    const sentences = ch.content
      .split(/(?<=[。！？.!?])/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 18 && s.length <= 120);

    if (sentences.length > 0) {
      const quote = sentences[0];
      candidates.push({
        oneLine: quote.length > 38 ? `${quote.slice(0, 36)}…` : quote,
        book: bookTitle,
        chapter: ch.chapter,
        quote,
        appliesTo: "T2、T5",
        falsifiedWhen: "出现反例数据或前置假设不再成立时",
      });
    }
  }
  return candidates;
}

/**
 * Step 3 of Real-Time Ingestion: Extracts candidate decision rules (viewpoints/金句) via MCP LLM,
 * grounded strictly to verbatim quotes present in the uploaded book chunks.
 */
export async function extractViewpointsFromBook(params: {
  bookId: string;
  maxRules?: number;
}): Promise<{
  bookId: string;
  bookTitle: string;
  candidates: ExtractedRuleCandidate[];
  mode: "mcp-llm" | "heuristic";
}> {
  const db = getDb();
  const bookRow = db
    .prepare("SELECT id, title FROM books WHERE id = ?")
    .get(params.bookId) as { id: string; title: string } | undefined;

  if (!bookRow) {
    throw new Error("未找到指定书目，请先上传并完成分块索引。");
  }

  const maxRules = Math.min(Math.max(params.maxRules ?? 5, 1), 10);
  const chunks = getRepresentativeBookChunks(params.bookId, 10);
  if (chunks.length === 0) {
    throw new Error("该书目暂无可提炼的文本片段。");
  }

  const chunkContext = chunks
    .map((c, idx) => `[片段${idx + 1}] 章节：${c.chapter}\n原文：${c.content}`)
    .join("\n\n");

  try {
    const llmText = await callConfiguredLlm(
      [
        {
          role: "system",
          content: `你是「个人决策审计系统」的知识提炼官。请从以下书籍片段中提炼最多 ${maxRules} 条高价值、可执行的一句话决策规则。
要求：
1. 必须全部使用中文，JSON 键名使用英文。
2. \`quote\` 必须从下方原文中**逐字复制**（至少15字），严禁改写或编造。
3. \`chapter\` 必须严格复制对应片段的章节名。
4. \`appliesTo\` 从 T1-T7、P1-P4、S1-S3、外部性闸门 中选择 1-2 个。
返回严格 JSON：
{
  "candidates": [
    {
      "oneLine": "一句话可执行的决策规则",
      "chapter": "对应片段章节名",
      "quote": "逐字原文>=15字",
      "appliesTo": "T2、T5",
      "falsifiedWhen": "该规则何时失效"
    }
  ]
}`,
        },
        {
          role: "user",
          content: `书名：${bookRow.title}\n\n${chunkContext}`,
        },
      ],
      { jsonMode: true }
    );

    if (llmText) {
      const cleaned = llmText
        .replace(/^```json\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned) as {
        candidates?: Array<{
          oneLine?: string;
          chapter?: string;
          quote?: string;
          appliesTo?: string;
          falsifiedWhen?: string;
        }>;
      };

      const verified: ExtractedRuleCandidate[] = [];
      for (const item of parsed.candidates ?? []) {
        if (!item.oneLine || !item.quote) continue;
        const matched = findMatchingQuoteInChunks(item.quote, chunks);
        if (!matched) continue;
        verified.push({
          oneLine: item.oneLine.trim(),
          book: bookRow.title,
          chapter: item.chapter?.trim() || matched.chapter,
          quote: matched.quote,
          appliesTo: item.appliesTo?.trim() || "T2",
          falsifiedWhen:
            item.falsifiedWhen?.trim() || "客观样本证伪或前置条件变化时",
        });
      }

      if (verified.length > 0) {
        return {
          bookId: bookRow.id,
          bookTitle: bookRow.title,
          candidates: verified.slice(0, maxRules),
          mode: "mcp-llm",
        };
      }
    }
  } catch {
    // Fall back to deterministic verbatim extractor
  }

  return {
    bookId: bookRow.id,
    bookTitle: bookRow.title,
    candidates: extractHeuristicCandidates(bookRow.title, chunks, maxRules),
    mode: "heuristic",
  };
}
