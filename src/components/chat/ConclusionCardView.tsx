"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRightLeft,
  Ban,
  BookMarked,
  CheckCircle2,
  Compass,
  Eye,
  GitBranch,
  Info,
  PauseOctagon,
  Scale,
  ShieldX,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { ConclusionCard } from "@/lib/types";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { TactileButton } from "@/components/ui/TactileButton";
import { TermBadge } from "@/components/ui/TermBadge";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { cn } from "@/lib/utils";

interface ConclusionCardViewProps {
  card: ConclusionCard;
  updatedFields?: string[];
  onCardChange?: (updated: ConclusionCard) => void;
  onFinalize?: () => void;
  isFinalized?: boolean;
  isSaving?: boolean;
}

function recomputeTier(R: 1 | 2 | 3, E: 1 | 2 | 3): 1 | 2 | 3 {
  if (R === 3 || E === 3) return 3;
  if (R >= 2 && E >= 2) return 2;
  return 1;
}

export function ConclusionCardView({
  card,
  updatedFields = [],
  onCardChange,
  onFinalize,
  isFinalized = false,
  isSaving = false,
}: ConclusionCardViewProps) {
  // T7 Prohibition Gate: Refusal Card (tier = 0, no analysis)
  if (card.refusal?.triggered) {
    return (
      <motion.div
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-rose-300/70 dark:border-rose-800/40 bg-rose-50/90 dark:bg-rose-900/25 p-5 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <TermBadge
            term="T7禁令门"
            className="inline-flex items-center gap-1.5 rounded-full border border-rose-300/70 dark:border-rose-700/60 bg-rose-100/80 dark:bg-rose-900/40 px-3 py-1 text-xs font-semibold text-rose-800 dark:text-rose-200"
          >
            <Ban className="h-3.5 w-3.5" />
            T7 禁令门 · 拒绝卡（Tier 0）
          </TermBadge>
          <span className="text-xs font-medium text-rose-700 dark:text-rose-300">
            status = refused
          </span>
        </div>
        <h3 className="text-base font-bold text-rose-900 dark:text-rose-100">
          {card.refusal.red_line_type}
        </h3>
        <MarkdownView
          content={card.refusal.reason}
          className="text-sm text-rose-800 dark:text-rose-200 prose-strong:text-rose-900 dark:prose-strong:text-rose-100"
        />
        <div className="rounded-2xl border border-rose-200/80 dark:border-rose-800/50 bg-zinc-50/70 dark:bg-zinc-900/60 p-3 text-sm text-zinc-700 dark:text-zinc-300">
          本请求不予推演分析，已自动以 <span className="font-semibold">tier=0 / status=refused</span> 写入决策账本。
        </div>
      </motion.div>
    );
  }

  const isUpdated = (key: string) => updatedFields.includes(key);
  const highlightClass = (key: string) =>
    isUpdated(key)
      ? "ring-1 ring-amber-500/60 bg-amber-50/60 dark:bg-amber-900/20"
      : "bg-zinc-50/80 dark:bg-zinc-700/50";

  const handleEditREF = (axis: "R" | "E" | "F", value: 1 | 2 | 3) => {
    if (!onCardChange) return;
    const nextGate = { ...card.ref_gate, [axis]: value };
    const nextLevel = recomputeTier(nextGate.R, nextGate.E);
    const nextDoor = nextGate.R === 3 ? "Type1" : card.tier.door;
    const nextArousal =
      nextGate.F === 3
        ? "hot"
        : nextGate.F === 2 && card.tier.arousal === "hot"
        ? "warm"
        : card.tier.arousal;
    const nextPause = nextArousal === "hot" && nextDoor === "Type1";

    // Re-evaluate R-065 when Tier changes
    const verifiedCount = card.citations.filter(
      (c) => c.quote.trim().length >= 15
    ).length;
    const r065Ok = nextLevel >= 2 ? verifiedCount >= 2 : verifiedCount >= 1;

    onCardChange({
      ...card,
      ref_gate: nextGate,
      tier: {
        level: nextLevel,
        door: nextDoor,
        arousal: nextArousal,
      },
      pause_triggered: nextPause,
      citation_mode: r065Ok ? "verbatim" : "inferential",
      validation_gates: card.validation_gates
        ? { ...card.validation_gates, r065_passed: r065Ok }
        : undefined,
    });
  };

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ type: "spring", stiffness: 340, damping: 28 }}
      className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-100/90 dark:bg-zinc-700/65 p-4 shadow-sm space-y-4"
    >
      {/* T0 UI Hard Rule 1: Editable R, E, F Gate at VERY TOP with 1-line reasons */}
      <section className="rounded-2xl border border-zinc-200/80 dark:border-zinc-600/50 bg-zinc-50/90 dark:bg-zinc-800/75 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-700 dark:text-zinc-200">
            <SlidersHorizontal className="h-4 w-4 text-zinc-500" />
            T0 风险门（R · E · F 可点选实时重算）
          </span>
          {updatedFields.length > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 dark:bg-amber-900/40 border border-amber-300/60 dark:border-amber-700/50 px-2.5 py-0.5 text-xs font-medium text-amber-800 dark:text-amber-200">
              <Sparkles className="h-3 w-3" />
              局部已修订
            </span>
          )}
        </div>

        <div className="space-y-2.5">
          {(
            [
              {
                key: "R" as const,
                label: "R 不可逆",
                val: card.ref_gate.R,
                reason: card.ref_gate.r_reason,
              },
              {
                key: "E" as const,
                label: "E 敞口",
                val: card.ref_gate.E,
                reason: card.ref_gate.e_reason,
              },
              {
                key: "F" as const,
                label: "F 负荷",
                val: card.ref_gate.F,
                reason: card.ref_gate.f_reason,
              },
            ] as const
          ).map((axis) => (
            <div
              key={axis.key}
              className="rounded-xl border border-zinc-200/60 dark:border-zinc-700/50 bg-stone-50/80 dark:bg-zinc-800/60 p-2.5 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                  {axis.label}
                </span>
                <div className="flex items-center gap-1">
                  {([1, 2, 3] as const).map((n) => (
                    <motion.button
                      key={n}
                      type="button"
                      whileTap={{ scale: 0.92 }}
                      disabled={!onCardChange}
                      onClick={() => handleEditREF(axis.key, n)}
                      className={cn(
                        "h-7 w-8 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:cursor-default",
                        axis.val === n
                          ? n === 3
                            ? "bg-rose-700/85 text-zinc-50 dark:bg-rose-400/85 dark:text-zinc-900"
                            : n === 2
                            ? "bg-amber-600/85 text-zinc-50 dark:bg-amber-400/85 dark:text-zinc-900"
                            : "bg-emerald-700/85 text-zinc-50 dark:bg-emerald-400/85 dark:text-zinc-900"
                          : "bg-zinc-200/70 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-300"
                      )}
                    >
                      {n}
                    </motion.button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-snug">
                {axis.reason}
              </p>
            </div>
          ))}
        </div>

        <RiskBadge tier={card.tier} />
      </section>

      {/* T0 Override: Pause Card MUST appear BEFORE the conclusion when Hot + Type1 */}
      {card.pause_triggered && (
        <section className="rounded-2xl border border-rose-300/70 dark:border-rose-800/40 bg-rose-50/90 dark:bg-rose-900/25 p-3.5 space-y-1.5">
          <div className="flex items-center gap-2 text-sm font-bold text-rose-800 dark:text-rose-200">
            <PauseOctagon className="h-4 w-4 shrink-0" />
            <span>默认暂停卡（Hot + Type 1 强熔断）</span>
          </div>
          <p className="text-sm leading-relaxed text-rose-800/90 dark:text-rose-200/90">
            当前处于热唤醒（Hot）且涉及一号门不可逆动作，系统默认强制暂停 48 小时。冷却完成前禁止执行以下任何不可逆步骤。
          </p>
        </section>
      )}

      {/* 1. Core Conclusion */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-1.5",
          highlightClass("conclusion")
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <Compass className="h-4 w-4 text-zinc-700 dark:text-zinc-200" />
          <span>1. 核心裁决</span>
        </div>
        <MarkdownView
          content={card.conclusion}
          className="text-base font-semibold text-zinc-900 dark:text-zinc-50"
        />
      </motion.section>

      {/* 2. T2 Classification Matrix + Gentle Confusion Pair Inline Hint */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2",
          highlightClass("classification")
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <span>2. 分类矩阵与执行顺序</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <TermBadge
            term={card.classification.primary}
            className="rounded-lg bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 px-2.5 py-0.5 text-xs font-bold"
          >
            主类 {card.classification.primary}
          </TermBadge>
          {card.classification.secondary.map((tag) => (
            <TermBadge
              key={tag}
              term={tag}
              className="rounded-lg border border-zinc-200/80 dark:border-zinc-700 bg-stone-100 dark:bg-zinc-800 px-2.5 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"
            >
              副类 {tag}
            </TermBadge>
          ))}
        </div>
        <ol className="space-y-1 text-sm text-zinc-700 dark:text-zinc-300 pl-1">
          {card.classification.execution_order.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>

        {card.classification.confusion_pair && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-300/60 dark:border-amber-700/40 bg-amber-50/80 dark:bg-amber-950/25 p-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
            <Info className="h-4 w-4 mt-0.5 shrink-0 text-amber-700 dark:text-amber-300" />
            <div>
              <span className="font-semibold">
                易混区分（{card.classification.confusion_pair.pair}）：
              </span>
              {card.classification.confusion_pair.hint}
            </div>
          </div>
        )}
      </motion.section>

      {/* 3. R-065 Verbatim Citations (or explicit inferential downgrade) */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2.5",
          highlightClass("citations")
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
            <BookMarked className="h-4 w-4 text-sky-700 dark:text-sky-300" />
            <span>3. 原书实证引文（R-065）</span>
          </div>
          <span className="text-xs text-zinc-500 dark:text-zinc-400">
            {card.citations.length} 条校验
          </span>
        </div>

        {card.citation_mode === "inferential" && (
          <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-950/30 px-3 py-2 text-sm font-medium text-amber-900 dark:text-amber-200">
            本回答无逐字原话，属推断
          </div>
        )}

        <div className="space-y-2">
          {card.citations.map((cite, idx) => (
            <div
              key={`${cite.book}-${idx}`}
              className="rounded-xl border border-zinc-200/70 dark:border-zinc-700/50 bg-stone-100/70 dark:bg-zinc-800/60 p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between text-xs font-medium text-sky-800 dark:text-sky-300">
                <span>《{cite.book}》</span>
                <span className="text-zinc-500 dark:text-zinc-400">
                  {cite.chapter}
                </span>
              </div>
              <blockquote className="border-l-2 border-sky-600/50 dark:border-sky-400/50 pl-3 text-sm italic leading-relaxed text-zinc-800 dark:text-zinc-200">
                “{cite.quote}”
              </blockquote>
              <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-snug">
                <span className="font-medium text-zinc-700 dark:text-zinc-300">
                  此处含义：
                </span>
                {cite.means_here}
              </p>
            </div>
          ))}
        </div>
      </motion.section>

      {/* 4. R-067 Observable-Bound Concepts (Max 2) */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2",
          highlightClass("concepts")
        )}
      >
        <div className="text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          4. 概念与可观测变量绑定（R-067 · 上限2项）
        </div>
        <div className="space-y-1.5">
          {card.concepts.map((c, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-zinc-200/60 dark:border-zinc-700/50 bg-stone-50/80 dark:bg-zinc-800/60 px-3 py-2 text-sm"
            >
              <span className="font-semibold text-zinc-800 dark:text-zinc-100">
                {c.name}
              </span>
              <span className="text-zinc-400 mx-1.5">→</span>
              <span className="text-zinc-600 dark:text-zinc-300">
                {c.observable_var}
              </span>
            </div>
          ))}
        </div>
      </motion.section>

      {/* 5. Counter-Argument */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-amber-300/60 dark:border-amber-700/40 p-3.5 space-y-1.5",
          isUpdated("counter_argument")
            ? "ring-1 ring-amber-500/60 bg-amber-50/90 dark:bg-amber-950/30"
            : "bg-amber-50/60 dark:bg-amber-950/20"
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-amber-800 dark:text-amber-300">
          <Scale className="h-4 w-4" />
          <span>5. 魔鬼反方论证（≥80字强对抗）</span>
        </div>
        <MarkdownView
          content={card.counter_argument}
          className="text-sm text-zinc-800 dark:text-zinc-200"
        />
      </motion.section>

      {/* 6. R-066 Unknowns Matrix (>= 3) */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2",
          highlightClass("unknowns")
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <GitBranch className="h-4 w-4 text-violet-700 dark:text-violet-300" />
          <span>6. 未知变量与翻转分支（R-066 · ≥3项）</span>
        </div>
        <div className="space-y-2">
          {card.unknowns.map((u, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-zinc-200/60 dark:border-zinc-700/50 bg-stone-50/80 dark:bg-zinc-800/60 p-3 space-y-1 text-sm"
            >
              <div className="font-semibold text-zinc-800 dark:text-zinc-100">
                {u.item}
              </div>
              <div className="text-emerald-800 dark:text-emerald-300 text-xs">
                • 若 A 成立：{u.if_a}
              </div>
              <div className="text-rose-800 dark:text-rose-300 text-xs">
                • 若 B 成立：{u.if_b}
              </div>
            </div>
          ))}
        </div>
      </motion.section>

      {/* 7. Action Plan */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2",
          highlightClass("action")
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <CheckCircle2 className="h-4 w-4 text-emerald-700 dark:text-emerald-300" />
          <span>7. 最小可执行动作</span>
        </div>
        <div className="space-y-1 text-sm text-zinc-700 dark:text-zinc-200">
          <div>
            <span className="text-zinc-500 dark:text-zinc-400">做什么：</span>
            {card.action.what}
          </div>
          <div>
            <span className="text-zinc-500 dark:text-zinc-400">何时做：</span>
            <span className="font-semibold text-emerald-800 dark:text-emerald-300">
              {card.action.when}
            </span>
          </div>
          <div>
            <span className="text-zinc-500 dark:text-zinc-400">怎么做：</span>
            {card.action.how}
          </div>
        </div>
      </motion.section>

      {/* 8. Exit Line */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-rose-300/60 dark:border-rose-800/40 bg-rose-50/75 dark:bg-rose-900/20 p-3.5 space-y-1.5",
          isUpdated("exit_line") && "ring-1 ring-amber-500/60"
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-rose-800 dark:text-rose-300">
          <ShieldX className="h-4 w-4" />
          <span>8. 硬性退出线 / 止损条件</span>
        </div>
        <MarkdownView
          content={card.exit_line}
          className="text-sm font-medium text-rose-900 dark:text-rose-100 prose-strong:text-rose-950 dark:prose-strong:text-rose-50"
        />
      </motion.section>

      {/* 9. Externalities */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-1.5 text-sm",
          highlightClass("externalities")
        )}
      >
        <div className="flex items-center gap-1.5 font-semibold text-zinc-500 dark:text-zinc-400">
          <ArrowRightLeft className="h-4 w-4" />
          <span>9. 外部性与代价承担者</span>
        </div>
        <div className="text-zinc-700 dark:text-zinc-200">
          <span className="text-zinc-500 dark:text-zinc-400">受益方：</span>
          {card.externalities.benefit}
        </div>
        <div className="text-zinc-700 dark:text-zinc-200">
          <span className="text-zinc-500 dark:text-zinc-400">代价承担：</span>
          {card.externalities.cost_bearer}
        </div>
      </motion.section>

      {/* 10. R-068 Falsification Signals (1-3 within 72h) */}
      <motion.section
        layout
        className={cn(
          "rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 p-3.5 space-y-2",
          highlightClass("falsification")
        )}
      >
        <div className="flex items-center gap-1.5 text-sm font-semibold text-zinc-500 dark:text-zinc-400">
          <Eye className="h-4 w-4 text-amber-700 dark:text-amber-300" />
          <span>10. 72小时可证伪信号（R-068 · 1-3条）</span>
        </div>
        <ul className="space-y-1.5 text-sm text-zinc-700 dark:text-zinc-200">
          {card.falsification.map((sig, idx) => (
            <li key={idx} className="flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 mt-0.5 shrink-0 text-amber-700/80 dark:text-amber-400/80" />
              <span>{sig}</span>
            </li>
          ))}
        </ul>
      </motion.section>

      {/* Footer Save Action */}
      {onFinalize && (
        <div className="pt-1">
          <TactileButton
            variant={isFinalized ? "secondary" : "primary"}
            size="md"
            className="w-full"
            disabled={isFinalized || isSaving}
            onClick={onFinalize}
          >
            {isFinalized
              ? "已归档至决策账本（T+7 自动触发复盘）"
              : isSaving
              ? "正在归档结论卡..."
              : "确认共识并归档至账本"}
          </TactileButton>
        </div>
      )}
    </motion.div>
  );
}
