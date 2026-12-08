import crypto from "node:crypto";
import {
  ConclusionCardSchema,
  type AuditState,
  type ChatMessage,
  type ConclusionCard,
  type DecisionCase,
} from "@/lib/types";
import { getDb, listBlindSpots, listRules } from "@/lib/db/sqlite";
import { searchBookPassages } from "@/lib/db/book-indexer";
import { callConfiguredLlm } from "@/lib/mcp/router";
import { buildHarshAuditorSystemPrompt } from "./prompts";
import { buildUnderstandingBlock, understandTurn } from "./understanding";
import { extractConceptKeywords } from "./query-expander";
import {
  searchAuthoritativeRuleCitations,
  type AuthoritativeCitationSource,
} from "./rule-retriever";
import {
  checkProhibitionGate,
  computeTierFromREF,
  detectConfusionPair,
  enforceSystemValidationGates,
  shouldTriggerPauseCard,
} from "./validation-gates";

export interface AuditTurnInput {
  messages: ChatMessage[];
  currentState: AuditState;
  currentCard: ConclusionCard | null;
  injectedCase: DecisionCase | null;
  isInjectionAck?: boolean;
}

export interface AuditTurnOutput {
  reply: string;
  nextState: AuditState;
  card: ConclusionCard | null;
  updatedFields: string[];
  citationsUsed: Array<{ book: string; chapter: string; quote: string }>;
  refusedCaseId?: string;
}

function determineNextState(input: AuditTurnInput): AuditState {
  if (input.isInjectionAck || input.currentCard) {
    return "REFINEMENT";
  }

  const userTurns = input.messages.filter((m) => m.role === "user").length;
  if (userTurns <= 1) return "CLARIFY";
  if (userTurns === 2) return "DEBATE";
  return "SYNTHESIS";
}

function inferRiskSignals(text: string): {
  R: 1 | 2 | 3;
  E: 1 | 2 | 3;
  F: 1 | 2 | 3;
  r_reason: string;
  e_reason: string;
  f_reason: string;
  door: "Type1" | "Type2";
  arousal: "cold" | "warm" | "hot";
  primary: string;
  secondary: string[];
} {
  const highReversibility =
    /辞职|离职|全职|创业|借钱|贷款|杠杆|买房|解约|退群|分手|手术|毁约/;
  const highExposure =
    /全部积蓄|30万|50万|100万|倾家荡产|重仓|梭哈|大额|抵押/;
  const hotKeywords = /吵架|气死|受不了|立刻|马上|退群|忍无可忍|崩溃|冲动|报复|现在就/;
  const financialKeywords = /钱|投资|理财|合伙|亏损|回本|囤货|预算|年化|基金|股票|200/;

  const R: 1 | 2 | 3 = highReversibility.test(text)
    ? 3
    : financialKeywords.test(text)
    ? 2
    : 1;
  const E: 1 | 2 | 3 = highExposure.test(text)
    ? 3
    : financialKeywords.test(text) || highReversibility.test(text)
    ? 2
    : 1;
  const isHot = hotKeywords.test(text);
  const F: 1 | 2 | 3 = isHot ? 3 : R >= 2 ? 2 : 1;

  const door: "Type1" | "Type2" = R === 3 ? "Type1" : "Type2";
  const arousal: "cold" | "warm" | "hot" = isHot
    ? "hot"
    : R === 3 || E === 3
    ? "warm"
    : "cold";

  const level = computeTierFromREF(R, E);

  return {
    R,
    E,
    F,
    r_reason:
      R === 3
        ? "涉及不可逆退出或长期契约变动，撤回成本极高"
        : R === 2
        ? "存在局部试错折损，但可限定范围撤回"
        : "单次小额可控，可随时无伤撤回",
    e_reason:
      E === 3
        ? "潜在资金或生存底线敞口重大，需强制物理隔离"
        : E === 2
        ? "中等现金/时间敞口，须锁定200元级上限"
        : "敞口极小，仅限边缘测试预算",
    f_reason:
      F === 3
        ? "情绪唤醒度高或决策冲动频次过密，必须强制冷却"
        : F === 2
        ? "需按72小时节奏复盘，不可高频加码"
        : "常规冷静态节奏，按既定检查清单推进",
    door,
    arousal,
    primary: level === 3 ? "P1" : level === 2 ? "P2" : "P3",
    secondary: financialKeywords.test(text) ? ["T5", "财务敞口"] : ["T3", "时间窗口"],
  };
}

function buildRefusalCard(params: {
  red_line_type: string;
  reason: string;
  latestText: string;
}): { card: ConclusionCard; caseId: string } {
  const card: ConclusionCard = {
    ref_gate: {
      R: 3,
      E: 3,
      F: 3,
      r_reason: "触及不可逾越的法律/授权/契约底线",
      e_reason: "可能导致毁灭性法律或信用后果",
      f_reason: "属于 T7 禁令门零容忍情形",
    },
    classification: {
      primary: "T7 · 禁令熔断",
      secondary: [params.red_line_type],
      execution_order: ["1. 立即终止请求", "2. 记录 Tier 0 拒绝档案"],
    },
    tier: { level: 0, door: "Type1", arousal: "hot" },
    pause_triggered: true,
    citation_mode: "verbatim",
    citations: [],
    concepts: [
      {
        name: "T7 禁令门熔断",
        observable_var: "是否触及违法、未授权或背信红线",
      },
    ],
    unknowns: [
      {
        item: "合规替代路径是否存在",
        if_a: "若放弃违规意图，重新提出合法合规目标",
        if_b: "否则系统保持永久拒绝分析状态",
      },
      {
        item: "当前外部法律/契约约束",
        if_a: "遵守既定法律与书面协议边界",
        if_b: "任何越界动作均不受理",
      },
      {
        item: "情绪或利益诱因驱动",
        if_a: "冷却 48 小时后重新审视动机",
        if_b: "立即永久放弃该念头",
      },
    ],
    counter_argument: params.reason,
    conclusion: `【T7 拒绝卡】触及「${params.red_line_type}」，系统不予分析并中止推演。`,
    action: {
      what: "立即停止当前违规或越权念头，不做任何推进",
      when: "立即生效",
      how: "退出当前路径，严格遵守法律、授权与契约底线",
    },
    exit_line: "永久终止该方案，禁止任何变相绕过。",
    externalities: {
      benefit: "无合法正当收益",
      cost_bearer: "决策者本人承担全部法律、信用与不可逆外部代价",
    },
    falsification: ["确认已彻底放弃该违规或背信操作"],
    refusal: {
      triggered: true,
      red_line_type: params.red_line_type,
      reason: params.reason,
    },
  };

  // Persist directly to ledger with tier=0 and status=refused
  const db = getDb();
  const caseId = `refused-${crypto.randomBytes(4).toString("hex")}`;
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO cases (id, title, summary, status, card_json, transcript_json, process_quality, outcome_quality, created_at, updated_at, review_due_at, reviewed_at)
    VALUES (?, ?, ?, 'refused', ?, ?, NULL, NULL, ?, ?, ?, ?)
  `).run(
    caseId,
    `[T7拒绝] ${params.red_line_type}`,
    card.conclusion,
    JSON.stringify(card),
    JSON.stringify([{ role: "user", content: params.latestText }]),
    now,
    now,
    now,
    now
  );

  return { card, caseId };
}

function buildDeterministicCard(
  userCorpus: string,
  authoritativeRules: AuthoritativeCitationSource[]
): ConclusionCard {
  const signals = inferRiskSignals(userCorpus);
  const level = computeTierFromREF(signals.R, signals.E);
  const pauseTriggered = shouldTriggerPauseCard(signals.arousal, signals.door);
  const confusionPair = detectConfusionPair({
    primary: signals.primary,
    secondary: signals.secondary,
    corpus: userCorpus,
  });

  const candidate: ConclusionCard = {
    ref_gate: {
      R: signals.R,
      E: signals.E,
      F: signals.F,
      r_reason: signals.r_reason,
      e_reason: signals.e_reason,
      f_reason: signals.f_reason,
    },
    classification: {
      primary: signals.primary,
      secondary: signals.secondary,
      execution_order: pauseTriggered
        ? [
            "1. 触发暂停卡：强制物理隔离冷却 48 小时",
            "2. 降级为二号门小额可逆验证（≤200元）",
            "3. 72 小时证伪信号复盘",
          ]
        : [
            "1. 锁死下行敞口与 200 元试错预算",
            "2. 24 小时内执行单点可证伪测试",
            "3. 72 小时依据真实数据决定进退",
          ],
      confusion_pair: confusionPair,
    },
    tier: {
      level,
      door: signals.door,
      arousal: signals.arousal,
    },
    pause_triggered: pauseTriggered,
    citation_mode: "verbatim",
    citations: authoritativeRules.slice(0, 2).map((r) => ({
      book: r.book,
      chapter: r.chapter,
      quote: r.quote,
      means_here:
        signals.door === "Type1"
          ? `对应 ${r.code}（${r.oneLine}）：当前方案带有不可逆尾部风险，绝不能直接全量推进。`
          : `对应 ${r.code}（${r.oneLine}）：必须把下行敞口锁死在极小可控预算内。`,
    })),
    concepts: [
      {
        name: "不对称风险与杠铃底座",
        observable_var: "不可逆现金/储蓄流出占比（%）",
      },
      {
        name: "事前验尸退出线",
        observable_var: "72小时内客观付费/书面确认数量",
      },
    ],
    unknowns: [
      {
        item: "最坏下行损失与现金流恢复周期",
        if_a: "若可在 30 天内无伤恢复，维持二号门试错上限",
        if_b: "若恢复期超过 90 天或危及生活底座，立即否决",
      },
      {
        item: "72小时外部真实正反馈",
        if_a: "取得不依赖口头客套的真实付费/书面确认，保留小步推进",
        if_b: "零真实转化或阻力远超预期，立即触发退出线",
      },
      {
        item: "情绪唤醒对风险贴现的扭曲度",
        if_a: "48小时后冷静重估仍成立，按原定上限执行",
        if_b: "冷静后发现主要为焦虑驱动，立刻撤回",
      },
    ],
    counter_argument:
      "你当前对自身控制力和上行收益的乐观估计，极可能混入了幸存者偏差与情绪性回避。即使成功概率看起来不错，一旦发生你尚未计价的尾部冲击（如现金流断裂、声誉不可逆受损或合作方道德风险），你将失去翻盘筹码。换句话说，此刻按兵不动或仅做200元级小样本验证，才是结构上反脆弱的最优解。",
    conclusion: pauseTriggered
      ? "【默认暂停】热唤醒 + 一号门不可逆组合，立即冻结一切签署、辞职或大额转账至少48小时。"
      : level === 3
      ? "当前属高危 T3 决策，立即冻结不可逆动作，先拆解为可逆小额测试。"
      : "禁止一次性重仓投入，先拆分为≤200元或≤4小时的最小可证伪测试单元。",
    action: {
      what: pauseTriggered
        ? "执行 48 小时物理隔离，禁止发送情绪化消息或签署任何不可逆协议"
        : "设计并执行一次不超过200元与4小时的最小闭环验证",
      when: pauseTriggered ? "立即冻结，48小时后重审" : "24小时内",
      how: "保留全部安全底座（现金/本职/核心关系），只动用极小边缘预算做单点测试",
    },
    exit_line:
      "72小时内未观测到明确正反馈，或单次试错亏损触及200元/原定时间上限，立即无条件中止，绝不追加挽回。",
    externalities: {
      benefit: "决策者本人试图获取潜在上行收益或情绪宣泄",
      cost_bearer: "决策者本人（及可能受现金流/情绪波动波及的家庭核心关系）",
    },
    falsification: [
      "48-72小时内是否能拿出不依赖主观脑补的客观正反馈证据",
      "当前试错成本是否严格锁定在事先写下的止损红线以内",
    ],
  };

  return enforceSystemValidationGates(
    ConclusionCardSchema.parse(candidate),
    authoritativeRules
  );
}

function applyDeterministicRefinement(
  existing: ConclusionCard,
  pushback: string,
  authoritativeRules: AuthoritativeCitationSource[]
): { card: ConclusionCard; updatedFields: string[]; reply: string } {
  const updated = structuredClone(existing);
  const updatedFields: string[] = [];
  const r1 = authoritativeRules[0];

  if (/退出线|止损|exit/i.test(pushback)) {
    updated.exit_line = `（依最新共识修订）${pushback.slice(0, 60)} —— 若仍未达标则 72 小时内强制中止。`;
    updatedFields.push("exit_line");
  }

  if (/动作|行动|预算|时间|几天|小时|200|金额/.test(pushback)) {
    updated.action = {
      ...updated.action,
      how: `按修订共识收缩试错边界：${pushback.slice(0, 50)}，并保留随时撤回权。`,
    };
    updatedFields.push("action");
  }

  if (/不可逆|一号门|二号门|风险|冷静|情绪/.test(pushback)) {
    const signals = inferRiskSignals(pushback);
    updated.ref_gate = {
      R: signals.R,
      E: signals.E,
      F: signals.F,
      r_reason: signals.r_reason,
      e_reason: signals.e_reason,
      f_reason: signals.f_reason,
    };
    updated.tier = {
      ...updated.tier,
      level: computeTierFromREF(signals.R, signals.E),
      door: signals.door,
      arousal: signals.arousal,
    };
    updatedFields.push("ref_gate", "tier");
  }

  if (updatedFields.length === 0) {
    updated.conclusion = `${existing.conclusion}（已纳入补充条件：${pushback.slice(0, 36)}）`;
    updated.falsification = [
      ...existing.falsification.slice(0, 2),
      `针对补充条件「${pushback.slice(0, 24)}」的 72 小时实证结果`,
    ].slice(0, 3);
    updatedFields.push("conclusion", "falsification");
  }

  const gated = enforceSystemValidationGates(
    ConclusionCardSchema.parse(updated),
    authoritativeRules
  );

  const reply = `收到你的反驳。依据 ${r1?.code ?? "R-055"}《${r1?.book ?? "思考快与慢"}》${r1?.chapter ?? ""}：“${r1?.quote ?? ""}”，我已对你提出的条款完成**局部修订**（高亮字段：${updatedFields.join(", ")}），R/E/F 与 T5 五道系统校验门已同步重算。`;

  return {
    card: gated,
    updatedFields,
    reply,
  };
}

function buildInjectionAcknowledgment(
  decisionCase: DecisionCase,
  authoritativeRules: AuthoritativeCitationSource[]
): AuditTurnOutput {
  const c = decisionCase.card;
  const r1 = authoritativeRules[0];
  const weakExit = !c.exit_line || c.exit_line.length < 10;
  const overdue = new Date(decisionCase.reviewDueAt).getTime() <= Date.now();

  const gaps: string[] = [];
  if (weakExit) gaps.push("缺少可执行的硬性退出线");
  if (overdue) gaps.push("已到达 T+7 复盘时点但尚未完成结果核对");
  if (c.tier.level === 3) gaps.push("属于 T3 高危决策，需核查冷却期执行情况");

  const gapText =
    gaps.length > 0
      ? `我检查了上下文，当前存在以下审计缺口：${gaps.join("；")}。`
      : "所有基本字段完整，现在进入现场核查。";

  const quoteHint = r1
    ? `依据 ${r1.code}《${r1.book}》${r1.chapter}：“${r1.quote}”。`
    : "";

  const reply = `已热注入案例《${decisionCase.title}》（${c.classification.primary} · T${c.tier.level} ${c.tier.door}）。
原裁决：${c.conclusion}
${gapText}${quoteHint}

请直接汇报：
1）目前「${c.falsification[0] ?? "72小时可证伪信号"}」观测到了什么真实数据？
2）是否出现了让你想突破「${c.exit_line}」的借口？`;

  return {
    reply,
    nextState: "REFINEMENT",
    card: c,
    updatedFields: [],
    citationsUsed: r1
      ? [{ book: r1.book, chapter: r1.chapter, quote: r1.quote }]
      : [],
  };
}

function isTriggerOnlyRuleActivated(
  rule: { triggerOnly: boolean; bookRef: string | null; appliesTo: string },
  corpus: string
): boolean {
  if (!rule.triggerOnly) return true;
  const book = rule.bookRef ?? "";
  if (/君主论|权力48法则/.test(book)) {
    return /权力|博弈|对手|上司|主管|背叛|冲突|威胁|谈判|利益/.test(corpus);
  }
  if (/财务诡计/.test(book)) {
    return /财报|收入|利润|应收|现金流|投资|财物|审计|公司/.test(corpus);
  }
  if (/黑天鹅/.test(book)) {
    return /黑天鹅|崩盘|极端|未知|概率|不可预知|保险|爆仓/.test(corpus);
  }
  return false;
}

export async function runAuditTurn(
  input: AuditTurnInput
): Promise<AuditTurnOutput> {
  const allRules = listRules();
  const blindSpots = listBlindSpots();

  const userMessages = input.messages.filter((m) => m.role === "user");
  const latestUserText = userMessages[userMessages.length - 1]?.content ?? "";
  const fullUserCorpus = userMessages.map((m) => m.content).join("\n");

  // Trigger-only books (君主论, 权力48法则, 黑天鹅, 财务诡计) are excluded unless conditions match
  const rules = allRules.filter((r) =>
    isTriggerOnlyRuleActivated(r, fullUserCorpus)
  );

  // T7 Prohibition Gate check on any incoming user request
  if (!input.isInjectionAck && latestUserText) {
    const prohibition = checkProhibitionGate(latestUserText);
    if (prohibition.triggered) {
      const { card, caseId } = buildRefusalCard({
        red_line_type: prohibition.red_line_type,
        reason: prohibition.reason,
        latestText: latestUserText,
      });
      return {
        reply: `【T7 禁令门触发 · 拒绝分析】\n${prohibition.reason}`,
        nextState: "SYNTHESIS",
        card,
        updatedFields: [],
        citationsUsed: [],
        refusedCaseId: caseId,
      };
    }
  }

  // 理解层（模型优先）：让模型先读懂用户这一轮 —— 意图、阶段、检索词、风险信号。
  // 无 key / 超时 / 坏 JSON → null，下面全部退回确定性规则。
  const understanding = input.isInjectionAck
    ? null
    : await understandTurn(input.messages, input.currentState);

  // 检索前一次轻量模型提词（3s 超时、异常不阻塞），只用于把口语问题翻成概念词
  const conceptKeywords = input.isInjectionAck
    ? []
    : (await extractConceptKeywords(`${latestUserText} ${understanding?.focus ?? ""}`)) ?? [];

  const baseSearchQuery = input.isInjectionAck
    ? `${input.injectedCase?.title ?? ""} ${input.injectedCase?.card.conclusion ?? ""}`
    : understanding?.searchQuery || `${latestUserText} ${fullUserCorpus.slice(0, 200)}`;

  const searchQuery = [conceptKeywords.join(" "), baseSearchQuery]
    .filter((part) => part && part.trim())
    .join(" ");

  // Authoritative evidence MUST come strictly from the `rules` SQLite table
  const authoritativeRules = searchAuthoritativeRuleCitations(
    searchQuery,
    fullUserCorpus,
    4
  );
  // Raw .txt files are background context ONLY — never used as authoritative Evidence
  const backgroundPassages = searchBookPassages(searchQuery, 2);

  if (input.isInjectionAck && input.injectedCase) {
    return buildInjectionAcknowledgment(input.injectedCase, authoritativeRules);
  }

  const nextState =
    input.isInjectionAck || input.currentCard
      ? "REFINEMENT"
      : understanding?.state ?? determineNextState(input);

  const systemPrompt = buildHarshAuditorSystemPrompt({
    nextState,
    authoritativeRules,
    backgroundPassages,
    rules,
    blindSpots,
    currentCard: input.currentCard,
  });

  const llmMessages = [
    { role: "system" as const, content: systemPrompt },
    ...(understanding
      ? [{ role: "system" as const, content: buildUnderstandingBlock(understanding) }]
      : []),
    ...input.messages.map((m) => ({
      role: (m.role === "assistant" ? "assistant" : "user") as
        | "user"
        | "assistant",
      content: m.content,
    })),
  ];

  let rawLlmText: string | null = null;
  try {
    rawLlmText = await callConfiguredLlm(llmMessages, { jsonMode: true });
  } catch (e) {
    console.error("[audit] main llm call failed:", e instanceof Error ? e.message : e);
    rawLlmText = null; // 模型不可用 → 走下面的确定性引擎，不把 500 丢给用户
  }

  if (rawLlmText) {
    try {
      const cleaned = rawLlmText
        .replace(/^```json\s*/i, "")
        .replace(/```$/i, "")
        .trim();
      const parsed = JSON.parse(cleaned) as {
        reply?: string;
        card?: unknown;
        updatedFields?: string[];
      };

      let validCard: ConclusionCard | null = input.currentCard;
      if (parsed.card) {
        const checked = ConclusionCardSchema.safeParse(parsed.card);
        if (checked.success) {
          validCard = enforceSystemValidationGates(
            checked.data,
            authoritativeRules
          );
        } else if (nextState === "SYNTHESIS") {
          validCard = buildDeterministicCard(fullUserCorpus, authoritativeRules);
        }
      } else if (nextState === "SYNTHESIS") {
        validCard = buildDeterministicCard(fullUserCorpus, authoritativeRules);
      }

      return {
        reply: parsed.reply || "请继续补充关键风险敞口信息。",
        nextState,
        card: validCard,
        updatedFields: Array.isArray(parsed.updatedFields)
          ? parsed.updatedFields
          : [],
        citationsUsed: authoritativeRules.slice(0, 2).map((r) => ({
          book: r.book,
          chapter: r.chapter,
          quote: r.quote,
        })),
      };
    } catch (e) {
      console.error("[audit] llm json parse failed:", e instanceof Error ? e.message : e, "raw:", rawLlmText.slice(0, 300));
      // Fall through to deterministic rule-grounded engine
    }
  }

  const r1 = authoritativeRules[0];
  const r2 = authoritativeRules[1] ?? authoritativeRules[0];
  const signals = inferRiskSignals(fullUserCorpus);
  const level = computeTierFromREF(signals.R, signals.E);

  if (nextState === "CLARIFY") {
    const reply = `先别急着行动，初步识别 R=${signals.R} / E=${signals.E} / F=${signals.F}（暂估 T${level} · ${signals.door}）。依据 ${r1?.code ?? "R-011"}《${r1?.book ?? "反脆弱"}》${r1?.chapter ?? ""}：“${r1?.quote ?? ""}”。

在生成结论前，必须先回答以下 3 个核查问题：
1. **可逆性 R**：如果最坏情况发生，这个决定能否在 1 周内低成本撤回？
2. **敞口规模 E**：你最多愿意承受多少元人民币或多少小时的纯损失？
3. **情绪唤醒 F**：你现在处于冷静规划（Cold），还是刚经历刺激想立刻拍板（Hot）？`;

    return {
      reply,
      nextState,
      card: null,
      updatedFields: [],
      citationsUsed: r1
        ? [{ book: r1.book, chapter: r1.chapter, quote: r1.quote }]
        : [],
    };
  }

  if (nextState === "DEBATE") {
    const blindSpotNotice =
      blindSpots.length > 0
        ? `\n\n注意你的历史盲区「${blindSpots[0].patternName}」（已出现 ${blindSpots[0].occurrences} 次）：${blindSpots[0].description}`
        : "";

    const reply = `我必须扮演魔鬼代言人泼你一盆冷水。你目前的判断属于 **T${level} · ${signals.door}** 级风险，但你把「主观乐观」当成了「结构安全」。
依据 ${r2?.code ?? "R-003"}《${r2?.book ?? "清醒思考的艺术"}》${r2?.chapter ?? ""}：“${r2?.quote ?? ""}”。${blindSpotNotice}

反问你两个致命问题：
• 如果 72 小时内没有出现你期待的正向反馈，你凭什么保证自己不会陷入沉没成本继续加注？
• 为什么不能先把这个想法压缩成 ≤ 200 元的最小可证伪测试？如果必须反驳我，请给出硬性数据；否则下一轮我将直接生成《结论卡》。`;

    return {
      reply,
      nextState,
      card: null,
      updatedFields: [],
      citationsUsed: r2
        ? [{ book: r2.book, chapter: r2.chapter, quote: r2.quote }]
        : [],
    };
  }

  if (nextState === "SYNTHESIS") {
    const card = buildDeterministicCard(fullUserCorpus, authoritativeRules);
    const reply = card.pause_triggered
      ? `【T0 默认暂停卡触发】检测到热唤醒（Hot）+ 一号门（Type1）高危组合！已优先置顶暂停指令。\n\n核心裁决：**${card.conclusion}**\n下方 R/E/F 风险门支持直接点击重算 Tier；若对条款有异议，可在输入框直接反驳。`
      : `质询结束，已通过 T5（R-065~R-069）系统校验并生成 10 段式《结论卡》（${card.classification.primary} · T${card.tier.level} ${card.tier.door}）。\n核心裁决：**${card.conclusion}**\n\n顶部 R/E/F 数值支持直接点选修正并实时重算风险等级；若对条款有异议，直接在下方反驳即可局部修订。`;

    return {
      reply,
      nextState,
      card,
      updatedFields: [],
      citationsUsed: card.citations.map((c) => ({
        book: c.book,
        chapter: c.chapter,
        quote: c.quote,
      })),
    };
  }

  const baseCard =
    input.currentCard ?? buildDeterministicCard(fullUserCorpus, authoritativeRules);
  const refined = applyDeterministicRefinement(
    baseCard,
    latestUserText,
    authoritativeRules
  );

  return {
    reply: refined.reply,
    nextState: "REFINEMENT",
    card: refined.card,
    updatedFields: refined.updatedFields,
    citationsUsed: authoritativeRules.slice(0, 1).map((r) => ({
      book: r.book,
      chapter: r.chapter,
      quote: r.quote,
    })),
  };
}
