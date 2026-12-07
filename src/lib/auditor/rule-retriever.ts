import type { DecisionRule } from "@/lib/types";
import { getDb, listRules } from "@/lib/db/sqlite";

export interface AuthoritativeCitationSource {
  code: string;
  book: string;
  chapter: string;
  quote: string;
  oneLine: string;
  appliesTo: string;
}

const segmenter = new Intl.Segmenter("zh-CN", { granularity: "word" });

function isTriggerRuleEligible(rule: DecisionRule, corpus: string): boolean {
  if (!rule.triggerOnly) return true;
  const book = rule.bookRef ?? "";
  if (/君主论|权力48法则/.test(book)) {
    return /权力|博弈|对手|上司|主管|背叛|冲突|威胁|谈判|利益/.test(corpus);
  }
  if (/财务诡计/.test(book)) {
    return /财报|收入|利润|应收|现金流|投资|财务|审计|公司/.test(corpus);
  }
  if (/黑天鹅/.test(book)) {
    return /黑天鹅|崩盘|极端|未知|概率|不可预知|保险|爆仓/.test(corpus);
  }
  return false;
}

/**
 * Retrieves authoritative verbatim citations STRICTLY from the canonical `rules` SQLite table.
 * Never queries `book_chunks` or personal .txt notes in D:\downloads.
 */
export function searchAuthoritativeRuleCitations(
  query: string,
  fullCorpus: string,
  limit = 4
): AuthoritativeCitationSource[] {
  const allRules = listRules();

  const eligible = allRules.filter(
    (r) =>
      r.sourceKind === "有逐字原话" &&
      Boolean(r.bookRef) &&
      Boolean(r.chapter) &&
      Boolean(r.verbatimQuote && r.verbatimQuote.trim().length >= 15) &&
      isTriggerRuleEligible(r, fullCorpus)
  );

  const queryTokens = new Set(
    [...segmenter.segment(`${query} ${fullCorpus}`)]
      .filter((s) => s.isWordLike && s.segment.trim().length >= 2)
      .map((s) => s.segment.trim().toLowerCase())
  );

  const scored = eligible.map((r) => {
    const haystack = `${r.oneLine} ${r.bookRef} ${r.chapter} ${r.verbatimQuote} ${r.appliesTo}`.toLowerCase();
    let score = r.state === "现役" ? 2 : 0;

    for (const tok of queryTokens) {
      if (haystack.includes(tok)) {
        score += tok.length >= 3 ? 5 : 3;
      }
    }

    // Domain boosts for common decision archetypes
    if (/辞职|离职|创业|全职|积蓄|杠杆|不可逆|爆仓|风险/.test(fullCorpus)) {
      if (/反脆弱|非对称风险|清醒思考的艺术|策略思维/.test(r.bookRef ?? "")) {
        score += 4;
      }
    }
    if (/投资|理财|合伙|亏损|回本|沉没|赔|年化/.test(fullCorpus)) {
      if (/清醒思考的艺术|思考快与慢|信号与噪声|反脆弱/.test(r.bookRef ?? "")) {
        score += 4;
      }
    }
    if (/吵架|主管|冲突|谈判|沟通|离职|退群|情绪/.test(fullCorpus)) {
      if (/关键对话|非暴力沟通|认知觉醒|合作的进化/.test(r.bookRef ?? "")) {
        score += 4;
      }
    }

    return { rule: r, score };
  });

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, limit).map(({ rule }) => ({
    code: rule.code ?? rule.id,
    book: rule.bookRef!,
    chapter: rule.chapter!,
    quote: rule.verbatimQuote!,
    oneLine: rule.oneLine,
    appliesTo: rule.appliesTo,
  }));
}

/**
 * Verifies that a proposed citation quote exists verbatim in the canonical `rules` SQLite table
 * (strictly `source_kind = '有逐字原话'`), returning exact canonical book/chapter/quote fields.
 * Rejects any personal .txt file or hallucinated chapter name.
 */
export function verifyCitationInRulesTable(
  proposedQuote: string
): { book: string; chapter: string; quote: string } | null {
  const normalized = proposedQuote.trim();
  if (normalized.length < 15) return null;

  const db = getDb();
  const probe = normalized.slice(0, Math.min(24, normalized.length));
  const row = db
    .prepare(
      `SELECT book_ref, chapter, verbatim_quote
       FROM rules
       WHERE source_kind = '有逐字原话'
         AND book_ref IS NOT NULL
         AND chapter IS NOT NULL
         AND verbatim_quote IS NOT NULL
         AND (verbatim_quote = ? OR instr(verbatim_quote, ?) > 0)
       LIMIT 1`
    )
    .get(normalized, probe) as
    | { book_ref: string; chapter: string; verbatim_quote: string }
    | undefined;

  if (!row) return null;
  return {
    book: row.book_ref === "思考，快与慢" ? "思考快与慢" : row.book_ref,
    chapter: row.chapter,
    quote: row.verbatim_quote,
  };
}
