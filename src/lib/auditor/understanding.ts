import type { AuditState, ChatMessage } from "@/lib/types";
import { callConfiguredLlm } from "@/lib/mcp/router";

/**
 * 理解层（模型优先）
 * ------------------------------------------------------------------
 * 旧实现用两条确定性规则"理解"用户：
 *   1) determineNextState()：第 1 轮 CLARIFY、第 2 轮 DEBATE、第 3 轮 SYNTHESIS —— 只数轮数，不看内容；
 *   2) searchQuery = 最新一句 + 全量语料前 200 字 —— 关键词全量撒网。
 * 结果是：用户第一句就说完的事，它照样机械追问；用户换话题，阶段也不回落。
 *
 * 现在由模型先读一遍，产出 { 意图, 阶段, 检索词, 风险信号, 本轮焦点, 缺口 }；
 * 模型不可用（无 key / 超时 / 返回坏 JSON）时返回 null，调用方退回旧规则，绝不 500。
 */

export interface TurnUnderstanding {
  intent: string;
  state: AuditState;
  searchQuery: string;
  signals: { R: number; E: number; F: number };
  focus: string;
  missing: string[];
}

const VALID_STATES: AuditState[] = [
  "INTAKE",
  "CLARIFY",
  "DEBATE",
  "SYNTHESIS",
  "REFINEMENT",
];

function clampSignal(v: unknown): number {
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return 2;
  return Math.min(3, Math.max(1, Math.round(n)));
}

function buildUnderstandingSystemPrompt(currentState: AuditState): string {
  return `你是「个人决策审计官」的理解层。你只做一件事：读懂用户这一轮到底在说什么，判断决策走到哪一步，并给出检索关键词。

【阶段定义】不要按对话轮数机械升级，只看"信息是否足够下判断"：
- INTAKE：用户刚抛出一个决定/处境，且属于背景陈述或需要先建立事实（不是马上要结论）
- CLARIFY：要给出有用判断还缺关键事实（可逆性、敞口规模、时间压力、有没有备选方案）→ 必须先问
- DEBATE：用户已经给出足够信息，但仍有两个以上真实可选项需要权衡
- SYNTHESIS：信息足够，可以出结论卡
- REFINEMENT：已经有结论卡，用户在做修订、追问细节或换角度
用户换了话题、或新信息推翻了前面的前提 → 阶段可以回退（例如从 DEBATE 回到 CLARIFY）。

【风险信号】R=可逆性（3=几乎不能撤回：辞职/退学/解约/一次性大额不可退）；E=敞口（3=可能伤到本金或生计）；F=情绪唤醒（3=正在气头上/被推销当场催单）。
用户原话里能读到金额、期限、有没有备选，就据此填；读不到的按 2 填，并写进 missing，不要凭空假设成 1 或 3。

【输出】只输出一个 JSON 对象，不要 markdown 代码块，不要解释：
{
  "intent": "一句话复述用户真正在问什么（≤40 字，尽量用他自己的词）",
  "state": "INTAKE|CLARIFY|DEBATE|SYNTHESIS|REFINEMENT",
  "searchQuery": "检索决策规则用的具体名词短语，3-8 个，空格分隔；用用户原话里的实词（如 报课 8000 转行 数据分析 周末），不要抽象成'决策''风险'这类空词",
  "signals": {"R": 1, "E": 1, "F": 1},
  "focus": "这一轮最该追问或最该回答的那一件事（≤30 字）",
  "missing": ["还缺的关键事实，最多 3 条，没有就给空数组"]
}

当前阶段（上一轮结束时的状态，仅作参考，可被你的判断覆盖）：${currentState}`;
}

export async function understandTurn(
  messages: ChatMessage[],
  currentState: AuditState
): Promise<TurnUnderstanding | null> {
  const recent = messages
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-12)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  if (recent.length === 0) return null;

  let raw: string | null = null;
  try {
    raw = await callConfiguredLlm(
      [
        { role: "system", content: buildUnderstandingSystemPrompt(currentState) },
        ...recent,
      ],
      { jsonMode: true }
    );
  } catch (e) {
    console.error("[understand] call failed:", e instanceof Error ? e.message : e);
    return null;
  }
  if (!raw) { console.error("[understand] empty content"); return null; }

  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    const parsed = JSON.parse(cleaned) as Partial<TurnUnderstanding> & {
      signals?: { R?: unknown; E?: unknown; F?: unknown };
    };

    const state = VALID_STATES.includes(parsed.state as AuditState)
      ? (parsed.state as AuditState)
      : currentState;

    const searchQuery =
      typeof parsed.searchQuery === "string" && parsed.searchQuery.trim()
        ? parsed.searchQuery.trim().slice(0, 200)
        : "";

    return {
      intent: typeof parsed.intent === "string" ? parsed.intent.slice(0, 120) : "",
      state,
      searchQuery,
      signals: {
        R: clampSignal(parsed.signals?.R),
        E: clampSignal(parsed.signals?.E),
        F: clampSignal(parsed.signals?.F),
      },
      focus: typeof parsed.focus === "string" ? parsed.focus.slice(0, 80) : "",
      missing: Array.isArray(parsed.missing)
        ? parsed.missing.filter((x): x is string => typeof x === "string").slice(0, 3)
        : [],
    };
  } catch {
    return null;
  }
}

/** 把模型的理解结果压成一段系统提示，附在审计官提示词之后，避免它自己重新猜一遍。 */
export function buildUnderstandingBlock(u: TurnUnderstanding): string {
  const missing = u.missing.length > 0 ? u.missing.join("；") : "无";
  return `【本轮理解（理解层模型给出，以此为准）】
- 用户真正在问：${u.intent || "（未识别）"}
- 决策阶段：${u.state}
- 本轮焦点：${u.focus || "（未识别）"}
- 已知缺口：${missing}
- 风险信号初判：R=${u.signals.R} / E=${u.signals.E} / F=${u.signals.F}
要求：回复必须贴着"用户真正在问"说话，用他自己的词；不要重复追问缺口里没有的东西，也不要把缺口当已知。`;
}
