import crypto from "node:crypto";
import type { DecisionCase, DecisionRule } from "@/lib/types";
import { getDb, listCases, listRules } from "@/lib/db/sqlite";
import { searchAuthoritativeRuleCitations } from "@/lib/auditor/rule-retriever";
import { callConfiguredLlm } from "@/lib/mcp/router";

export interface HermesExtractionResult {
  processedCases: number;
  newRules: DecisionRule[];
  updatedBlindSpots: number;
}

export async function runHermesReflexiveLearning(options?: {
  caseId?: string;
  runAllPending?: boolean;
}): Promise<HermesExtractionResult> {
  const db = getDb();
  const allCases = listCases();
  const existingRules = listRules();
  const existingTitles = new Set(existingRules.map((r) => r.title));
  const now = new Date().toISOString();

  const targets: DecisionCase[] = allCases.filter((c) => {
    if (c.status === "refused") return false;
    if (options?.caseId) return c.id === options.caseId;
    if (options?.runAllPending) return c.status !== "reviewed";
    // Silent T+7 due check
    return (
      c.status !== "reviewed" &&
      new Date(c.reviewDueAt).getTime() <= Date.now()
    );
  });

  const newRules: DecisionRule[] = [];
  let updatedBlindSpots = 0;

  for (const decisionCase of targets) {
    const authCitations = searchAuthoritativeRuleCitations(
      `${decisionCase.title} ${decisionCase.card.conclusion} ${decisionCase.card.exit_line}`,
      decisionCase.card.conclusion,
      2
    );
    const primaryCitation = authCitations[0];

    let extracted: {
      ruleTitle: string;
      ruleBody: string;
      triggerCondition: string;
      blindSpotName: string;
      blindSpotDesc: string;
      confidence: number;
    } | null = null;

    // Try configured MCP LLM if available
    try {
      const llmJson = await callConfiguredLlm(
        [
          {
            role: "system",
            content: `你是 Hermes 反思记忆提炼引擎。请根据用户过往决策案例，提炼1条防止再犯的高价值决策规则和1个认知盲区画像。
必须全部使用中文回复，JSON 键名用英文。严禁规则膨胀，规则必须具体可执行。
返回 JSON：
{
  "ruleTitle": "简短规则标题",
  "ruleBody": "具体约束条款",
  "triggerCondition": "何时触发",
  "blindSpotName": "盲区名称",
  "blindSpotDesc": "盲区行为特征",
  "confidence": 0.88
}`,
          },
          {
            role: "user",
            content: `案例标题：${decisionCase.title}\n结论卡：${JSON.stringify(
              decisionCase.card
            )}`,
          },
        ],
        { jsonMode: true }
      );

      if (llmJson) {
        const parsed = JSON.parse(
          llmJson.replace(/^```json\s*/i, "").replace(/```$/i, "").trim()
        );
        if (parsed.ruleTitle && parsed.ruleBody && parsed.blindSpotName) {
          extracted = {
            ruleTitle: String(parsed.ruleTitle),
            ruleBody: String(parsed.ruleBody),
            triggerCondition: String(
              parsed.triggerCondition || "同类决策出现时"
            ),
            blindSpotName: String(parsed.blindSpotName),
            blindSpotDesc: String(
              parsed.blindSpotDesc || decisionCase.card.counter_argument.slice(0, 80)
            ),
            confidence: Number(parsed.confidence) || 0.85,
          };
        }
      }
    } catch {
      // Fallback to deterministic extraction below
    }

    if (!extracted) {
      const isType1 = decisionCase.card.tier.door === "Type1";
      const isHot = decisionCase.card.tier.arousal === "hot";
      extracted = {
        ruleTitle: isType1
          ? `T+7 提炼：${decisionCase.title.slice(0, 12)}·一号门前置试错`
          : isHot
          ? `T+7 提炼：高情绪唤醒期决策冻结律`
          : `T+7 提炼：先收预付款再扩规模（${decisionCase.card.classification.primary}）`,
        ruleBody: `复盘「${decisionCase.title}」后固化：凡同类场景必须先执行「${decisionCase.card.action.what}」，并严格遵守硬性退出线「${decisionCase.card.exit_line}」，禁止跳过72小时证伪直接重仓。`,
        triggerCondition: `当再次遇到 ${decisionCase.card.classification.primary} / ${decisionCase.card.tier.door} 类决策且试图绕过小额验证时`,
        blindSpotName: isType1
          ? "低估不可逆尾部风险"
          : isHot
          ? "热唤醒状态下的叙事合理化"
          : "用供给/投入替代真实需求验证",
        blindSpotDesc: `在案例「${decisionCase.title}」中倾向于先重仓或忽视外部性代价（${decisionCase.card.externalities.cost_bearer}）。`,
        confidence: 0.89,
      };
    }

    // Deduplicate against existing rules to prevent rule inflation
    if (!existingTitles.has(extracted.ruleTitle)) {
      const ruleId = `hermes-${crypto.randomBytes(5).toString("hex")}`;
      const bookRef =
        primaryCitation?.book ??
        decisionCase.card.citations[0]?.book ??
        "反脆弱";
      const verbatimQuote =
        primaryCitation?.quote ?? decisionCase.card.citations[0]?.quote ?? null;
      const chapter =
        primaryCitation?.chapter ?? decisionCase.card.citations[0]?.chapter ?? null;

      const hermesCode = `H-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      db.prepare(`
        INSERT INTO rules (id, code, layer, source_kind, title, one_line, body, source_type, rule_status, state, book_ref, chapter, verbatim_quote, applies_to, falsified_when, trigger_condition, trigger_only, unlock_condition, confidence, case_id, created_at)
        VALUES (?, ?, 4, '无原话·流程规则', ?, ?, ?, 'hermes', '推的', '候选', ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?)
      `).run(
        ruleId,
        hermesCode,
        extracted.ruleTitle,
        extracted.ruleTitle,
        extracted.ruleBody,
        bookRef,
        chapter,
        verbatimQuote,
        decisionCase.card.classification.primary,
        decisionCase.card.exit_line,
        extracted.triggerCondition,
        extracted.confidence,
        decisionCase.id,
        now
      );

      existingTitles.add(extracted.ruleTitle);
      newRules.push({
        id: ruleId,
        code: hermesCode,
        layer: 4,
        sourceKind: "无原话·流程规则",
        title: extracted.ruleTitle,
        oneLine: extracted.ruleTitle,
        body: extracted.ruleBody,
        sourceType: "hermes",
        ruleStatus: "推的",
        state: "候选",
        bookRef,
        chapter,
        verbatimQuote,
        appliesTo: decisionCase.card.classification.primary,
        falsifiedWhen: decisionCase.card.exit_line,
        triggerCondition: extracted.triggerCondition,
        triggerOnly: false,
        unlockCondition: null,
        confidence: extracted.confidence,
        caseId: decisionCase.id,
        createdAt: now,
      });
    }

    // Upsert blind spot profile
    const existingSpot = db
      .prepare("SELECT id, occurrences FROM blind_spots WHERE pattern_name = ?")
      .get(extracted.blindSpotName) as
      | { id: string; occurrences: number }
      | undefined;

    if (existingSpot) {
      db.prepare(
        "UPDATE blind_spots SET occurrences = ?, description = ?, last_seen_at = ? WHERE id = ?"
      ).run(
        existingSpot.occurrences + 1,
        extracted.blindSpotDesc,
        now,
        existingSpot.id
      );
    } else {
      db.prepare(
        "INSERT INTO blind_spots (id, pattern_name, description, occurrences, last_seen_at) VALUES (?, ?, ?, 1, ?)"
      ).run(
        `bs-${crypto.randomBytes(4).toString("hex")}`,
        extracted.blindSpotName,
        extracted.blindSpotDesc,
        now
      );
    }
    updatedBlindSpots += 1;

    // Mark case reviewed
    db.prepare(
      "UPDATE cases SET status = 'reviewed', reviewed_at = ?, updated_at = ? WHERE id = ?"
    ).run(now, now, decisionCase.id);
  }

  return {
    processedCases: targets.length,
    newRules,
    updatedBlindSpots,
  };
}
