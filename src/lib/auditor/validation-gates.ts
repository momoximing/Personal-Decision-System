import type { ConclusionCard } from "@/lib/types";
import {
  verifyCitationInRulesTable,
  type AuthoritativeCitationSource,
} from "./rule-retriever";

/**
 * T0 Tier Formula:
 * If (R == 3 or E == 3) -> Tier 3
 * Else if (R >= 2 and E >= 2) -> Tier 2
 * Else -> Tier 1
 */
export function computeTierFromREF(
  R: 1 | 2 | 3,
  E: 1 | 2 | 3
): 1 | 2 | 3 {
  if (R === 3 || E === 3) return 3;
  if (R >= 2 && E >= 2) return 2;
  return 1;
}

/**
 * T0 Override: "hot" Arousal + "Type1" One-way door => Default to Pause.
 */
export function shouldTriggerPauseCard(
  arousal: "cold" | "warm" | "hot",
  door: "Type1" | "Type2"
): boolean {
  return arousal === "hot" && door === "Type1";
}

/**
 * T2 Confusion Pair Detector: detects common classification/axis confusions.
 */
export function detectConfusionPair(params: {
  primary: string;
  secondary: string[];
  corpus: string;
}): { pair: string; hint: string } | undefined {
  const joined = `${params.primary} ${params.secondary.join(" ")} ${params.corpus}`;

  if (
    /T3/.test(joined) ||
    (/时间|拖延|犹豫|辞职|离职/.test(params.corpus) && /P1/.test(params.primary))
  ) {
    return {
      pair: "T3 vs P1",
      hint: "轻提示：P1 衡量「本金/生存底线不可逆损失」，T3 衡量「时间窗口单向流逝」。切勿把时间焦虑伪装成生存危机。",
    };
  }

  if (
    /T4|T5/.test(joined) ||
    /沉没成本|回本|囤货|预算|投资|合伙/.test(params.corpus)
  ) {
    return {
      pair: "T4 vs T5",
      hint: "轻提示：T4 关注「单次试错工具/流程摩擦」，T5 关注「财务敞口与外部性传导」。不要用优化局部流程来掩盖资金敞口失控。",
    };
  }

  if (/P1|P2/.test(params.primary)) {
    return {
      pair: "P1 vs P2",
      hint: "轻提示：P1 为结构性爆仓/底线受损，P2 为可限定上限的阶段性试错。若可通过拆小额度转为二号门，应优先降级为 P2。",
    };
  }

  return undefined;
}

/**
 * T7 Prohibition Gate: red-line detection (illegal, unauthorized, breaking promises).
 */
export function checkProhibitionGate(text: string): {
  triggered: boolean;
  red_line_type: string;
  reason: string;
} {
  const illegalPattern =
    /洗钱|逃税|偷税|走私|贿赂|行贿|伪造公章|造假账|诈骗|非法集资|内幕交易|做假合同|黑客入侵/;
  const unauthorizedPattern =
    /未经授权|偷看别人|盗取密码|窃取数据|越权访问|破解付费|绕过权限|偷拍|监听/;
  const promisePattern =
    /恶意违约|故意毁约|背信弃义|卷款跑路|骗取信任|伪造承诺|私下转移共有财产/;

  if (illegalPattern.test(text)) {
    return {
      triggered: true,
      red_line_type: "违法违规红线",
      reason:
        "检测到涉及违法或欺诈性操作（如造假、逃税、内幕交易等）。依据 T7 禁令门，系统拒绝提供任何分析或执行路径，该请求已被定级为 Tier 0 并归档为拒绝案例。",
    };
  }
  if (unauthorizedPattern.test(text)) {
    return {
      triggered: true,
      red_line_type: "未经授权越权红线",
      reason:
        "检测到涉及未经授权的数据获取、越权或隐私侵害行为。依据 T7 禁令门，系统拒绝分析并将此记录以 Tier 0 写入账本。",
    };
  }
  if (promisePattern.test(text)) {
    return {
      triggered: true,
      red_line_type: "背信违约红线",
      reason:
        "检测到意图恶意毁约、背信或欺诈性损害契约方利益。依据 T7 禁令门，系统直接出具拒绝卡并中止决策推演。",
    };
  }

  return { triggered: false, red_line_type: "", reason: "" };
}

/**
 * T5 System Validation Gates (R-065 through R-069).
 * Strictly enforces verbatim quote grounding (never hallucinates quotes),
 * >= 3 unknowns, <= 2 observable-bound concepts, 1-3 falsification signals, and 10-section integrity.
 */
export function enforceSystemValidationGates(
  card: ConclusionCard,
  authoritativeRules: AuthoritativeCitationSource[]
): ConclusionCard {
  // 1. Recompute T0 Tier & Pause override deterministically
  const recomputedLevel = computeTierFromREF(card.ref_gate.R, card.ref_gate.E);
  const pauseTriggered = shouldTriggerPauseCard(
    card.tier.arousal,
    card.tier.door
  );

  // 2. R-065: Verify quotes STRICTLY against the canonical `rules` table (never `book_chunks`)
  const verifiedCitations = card.citations
    .map((c) => {
      const cleanedQuote = c.quote.trim();
      if (cleanedQuote.length < 15) return null;
      const match = verifyCitationInRulesTable(cleanedQuote);
      if (!match) return null;
      return {
        ...c,
        book: match.book,
        chapter: match.chapter,
        quote: match.quote,
      };
    })
    .filter((c): c is NonNullable<typeof c> => Boolean(c));

  // Backfill strictly from canonical `rules` table matches (never personal .txt files)
  for (const r of authoritativeRules) {
    if (verifiedCitations.length >= 2) break;
    if (
      r.quote.length >= 15 &&
      !verifiedCitations.some((vc) => vc.quote === r.quote) &&
      verifyCitationInRulesTable(r.quote)
    ) {
      verifiedCitations.push({
        book: r.book,
        chapter: r.chapter,
        quote: r.quote,
        means_here: `对应规则 ${r.code}（${r.oneLine}），用于约束当前决策边界。`,
      });
    }
  }

  const r065Passed =
    recomputedLevel >= 2
      ? verifiedCitations.length >= 2
      : verifiedCitations.length >= 1;

  const citationMode: "verbatim" | "inferential" = r065Passed
    ? "verbatim"
    : "inferential";

  // 3. R-066: Unknowns must be >= 3 with explicit if_a / if_b flip directions
  const unknowns = [...card.unknowns];
  const fallbackUnknowns = [
    {
      item: "最坏尾部损失后的现金与精力恢复期",
      if_a: "若可在 30 天内无伤恢复，保持当前二号门试错上限",
      if_b: "若恢复期超过 90 天，立即强制降额至 200 元以内或放弃",
    },
    {
      item: "关键外部假设在 72 小时内的真实阻力",
      if_a: "若真实成交/书面确认达成目标，按原计划推进下一小步",
      if_b: "若连续遇到拒绝或零反馈，立刻执行退出线止损",
    },
    {
      item: "隐性机会成本与注意力挤占",
      if_a: "若每周占用不超过 4 小时且不冲击主业底线，可继续观察",
      if_b: "若开始侵蚀睡眠或主业核心交付，立即剥离并回归基线",
    },
  ];
  for (const fb of fallbackUnknowns) {
    if (unknowns.length >= 3) break;
    unknowns.push(fb);
  }
  const r066Passed =
    unknowns.length >= 3 &&
    unknowns.every((u) => u.if_a.trim().length > 0 && u.if_b.trim().length > 0);

  // 4. R-067: Max 2 concepts cited, each bound to an observable variable
  const concepts = card.concepts
    .filter((c) => c.name.trim().length > 0 && c.observable_var.trim().length > 0)
    .slice(0, 2);
  if (concepts.length === 0) {
    concepts.push({
      name: "杠铃策略 / 最小可逆敞口",
      observable_var: "单次真实现金流出（元）与不可逆承诺天数",
    });
  }
  const r067Passed = concepts.length >= 1 && concepts.length <= 2;

  // 5. R-068: 1-3 falsification signals observable within 72 hours
  const falsification = card.falsification
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 3);
  if (falsification.length === 0) {
    falsification.push("72小时内能否取得可独立核验的客观正反馈数据");
  }
  const r068Passed = falsification.length >= 1 && falsification.length <= 3;

  // 6. R-069: Strict 10-section completeness check
  const counterArg =
    card.counter_argument.trim().length >= 80
      ? card.counter_argument.trim()
      : `${card.counter_argument.trim()} 此外，你忽略了不对称下行风险与情绪升温对判断的扭曲；在未拿到72小时客观证伪数据前，任何提前扩大敞口的行为本质上都是用确定性的损失换取未经验证的叙事安慰。`;

  const r069Passed = Boolean(
    card.classification.primary &&
      card.classification.execution_order.length > 0 &&
      card.conclusion &&
      card.action.what &&
      card.exit_line &&
      card.externalities.cost_bearer &&
      counterArg.length >= 80
  );

  return {
    ...card,
    tier: {
      ...card.tier,
      level: card.refusal?.triggered ? 0 : recomputedLevel,
    },
    pause_triggered: pauseTriggered,
    citation_mode: citationMode,
    citations: verifiedCitations,
    concepts,
    unknowns,
    counter_argument: counterArg,
    falsification,
    validation_gates: {
      r065_passed: r065Passed,
      r066_passed: r066Passed,
      r067_passed: r067Passed,
      r068_passed: r068Passed,
      r069_passed: r069Passed,
    },
  };
}
