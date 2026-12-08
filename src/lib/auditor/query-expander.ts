import { callConfiguredLlm } from "@/lib/mcp/router";

/**
 * 检索前的一次轻量模型提词（P1，2026-12-08）
 * ---------------------------------------------------------------
 * 目的：把「我大三寒假该接远程实习还是准备考研」这种口语问题，提炼成
 * 「机会成本 沉没成本 职业选择 时间配置」这类可被 FTS5 命中的概念词。
 *
 * 硬约束：3 秒超时 + 任何异常 fail-soft（返回 null），绝不阻塞主推演流程。
 */

const KEYWORD_TIMEOUT_MS = 3000;
const MAX_KEYWORDS = 4;

const SYSTEM_PROMPT = `你是决策检索词提炼器。给定用户的一句决策问题，提炼 2-4 个最有助于检索「决策/经济/心理」专业概念的名词短语。

规则：
- 只用名词短语，不要动词短语、不要整句、不要解释。
- 优先用学术/教材里的通用概念词，例如：机会成本、沉没成本、边际效用、损失厌恶、可逆性、退出成本、信息不对称、锚定效应、路径依赖、职业选择、时间配置、风险敞口。
- 不要输出「决策」「风险」「选择」这类过于宽泛的空词。
- 输出严格为一个 JSON 对象：{"keywords": ["词1", "词2"]}`;

function normalizeKeywords(input: unknown): string[] | null {
  if (!Array.isArray(input)) return null;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== "string") continue;
    const word = item.trim().replace(/[「」《》"'，。；、]/g, "");
    if (word.length < 2 || word.length > 8) continue;
    if (seen.has(word)) continue;
    seen.add(word);
    out.push(word);
    if (out.length >= MAX_KEYWORDS) break;
  }
  return out.length >= 1 ? out : null;
}

export async function extractConceptKeywords(
  question: string
): Promise<string[] | null> {
  const trimmed = question.trim();
  if (trimmed.length < 6) return null;

  try {
    const raw = await Promise.race([
      callConfiguredLlm(
        [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: trimmed.slice(0, 500) },
        ],
        { jsonMode: true }
      ),
      new Promise<null>((resolve) =>
        setTimeout(() => resolve(null), KEYWORD_TIMEOUT_MS)
      ),
    ]);

    if (!raw) return null;
    const cleaned = raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const parsed = JSON.parse(cleaned) as { keywords?: unknown };
    return normalizeKeywords(parsed.keywords);
  } catch {
    // 超时 / 报错 / 坏 JSON 一律静默降级，用调用方的原关键词
    return null;
  }
}
