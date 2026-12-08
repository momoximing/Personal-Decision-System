"use client";

import React, { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Ban,
  CalendarClock,
  ChevronDown,
  ShieldX,
  Sparkles,
  Syringe,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import type { DecisionCase, QualityRating } from "@/lib/types";
import { RiskBadge } from "@/components/ui/RiskBadge";
import { TactileButton } from "@/components/ui/TactileButton";
import { TermBadge } from "@/components/ui/TermBadge";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { ConclusionCardView } from "@/components/chat/ConclusionCardView";
import { cn } from "@/lib/utils";

interface LedgerTabProps {
  cases: DecisionCase[];
  isLoading: boolean;
  onInjectCase: (decisionCase: DecisionCase) => void;
  onReviewCase: (caseId: string) => void;
  onUpdateQuality: (
    caseId: string,
    patch: { processQuality?: QualityRating; outcomeQuality?: QualityRating }
  ) => void;
  reviewingId: string | null;
}

export function LedgerTab({
  cases,
  isLoading,
  onInjectCase,
  onReviewCase,
  onUpdateQuality,
  reviewingId,
}: LedgerTabProps) {
  const [tierFilter, setTierFilter] = useState<-1 | 0 | 1 | 2 | 3>(-1);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = cases.filter((c) =>
    tierFilter === -1 ? true : c.card.tier.level === tierFilter
  );

  const totalCount = cases.length;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-3.5">
      {/* T9 Hard Rule: No trend charts or improvement claims when total rows < 30 */}
      <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-100/85 dark:bg-zinc-700/60 p-3.5 space-y-1 shadow-sm">
        <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
          <TermBadge
            term="T9"
            className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 dark:border-zinc-600/50 bg-zinc-50/80 dark:bg-zinc-800/70 px-2 py-0.5 text-xs font-medium text-zinc-600 dark:text-zinc-300"
          >
            T9 账本统计门限
          </TermBadge>
          <span>当前样本：{totalCount} / 30</span>
        </div>
        {totalCount < 30 ? (
          <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-200">
            样本不足，不作结论
          </p>
        ) : (
          <div className="flex items-center justify-between text-sm text-zinc-700 dark:text-zinc-200">
            <span>
              过程达标：{cases.filter((c) => c.processQuality === "good").length} 例
            </span>
            <span>
              结果达标：{cases.filter((c) => c.outcomeQuality === "good").length} 例
            </span>
          </div>
        )}
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
        {(
          [
            { id: -1, label: `全部 (${cases.length})` },
            { id: 3, label: "T3 高危" },
            { id: 2, label: "T2 审慎" },
            { id: 1, label: "T1 可控" },
            { id: 0, label: "T0 拒绝" },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTierFilter(item.id)}
            className={cn(
              "shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              tierFilter === item.id
                ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900"
                : "bg-stone-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 border border-zinc-200/70 dark:border-zinc-700/60"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <SkeletonCard lines={3} />
          <SkeletonCard lines={3} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-zinc-200/70 dark:border-zinc-700/60 bg-stone-100/70 dark:bg-zinc-800/60 p-6 text-center space-y-2">
          <p className="text-base font-medium text-zinc-700 dark:text-zinc-200">
            账本暂无对应案例
          </p>
          <p className="text-sm text-zinc-500 dark:text-zinc-400">
            结构已搭好，验证还很薄，正在积累案例。
          </p>
        </div>
      ) : (
        <div className="space-y-3 pb-4">
          {filtered.map((item) => {
            const isExpanded = expandedId === item.id;
            const isReviewed = item.status === "reviewed";
            const isRefused = item.status === "refused";

            return (
              <motion.div
                key={item.id}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-50/95 dark:bg-zinc-700/60 p-4 space-y-3 shadow-sm"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="min-w-0 text-base font-semibold text-zinc-900 dark:text-zinc-100 leading-snug line-clamp-2">
                      {item.title}
                    </h3>
                    <TermBadge
                      term={
                        isRefused
                          ? "T7已拒绝"
                          : isReviewed
                          ? "已复盘"
                          : "T+7待复盘"
                      }
                      className={cn(
                        "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium border",
                        isRefused
                          ? "bg-rose-100/80 text-rose-800 border-rose-300/60 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800/50"
                          : isReviewed
                          ? "bg-emerald-100/80 text-emerald-800 border-emerald-300/60 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800/50"
                          : "bg-amber-100/80 text-amber-800 border-amber-300/60 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800/50"
                      )}
                    >
                      {isRefused ? "T7 已拒绝" : isReviewed ? "已复盘" : "T+7 待复盘"}
                    </TermBadge>
                  </div>
                  <RiskBadge tier={item.card.tier} compact />
                </div>

                <p className="text-sm text-zinc-700 dark:text-zinc-200 leading-relaxed">
                  {item.card.conclusion}
                </p>

                <div className="flex items-start gap-2 rounded-xl border border-rose-200/70 dark:border-rose-800/40 bg-rose-50/75 dark:bg-rose-900/20 px-3 py-2 text-xs text-rose-800 dark:text-rose-200">
                  {isRefused ? (
                    <Ban className="h-4 w-4 mt-0.5 shrink-0" />
                  ) : (
                    <ShieldX className="h-4 w-4 mt-0.5 shrink-0" />
                  )}
                  <span className="line-clamp-2">
                    <strong className="font-semibold">退出线：</strong>
                    {item.card.exit_line}
                  </span>
                </div>

                {/* T9 Independent Process vs Outcome Quality Toggles */}
                {!isRefused && (
                  <div className="rounded-2xl border border-zinc-200/70 dark:border-zinc-700/50 bg-stone-100/70 dark:bg-zinc-900/50 p-3 space-y-2">
                    <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      T+7 独立评估（防结果偏误）
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <QualityToggleGroup
                        label="过程质量"
                        value={item.processQuality}
                        onChange={(v) =>
                          onUpdateQuality(item.id, { processQuality: v })
                        }
                      />
                      <QualityToggleGroup
                        label="结果质量"
                        value={item.outcomeQuality}
                        onChange={(v) =>
                          onUpdateQuality(item.id, { outcomeQuality: v })
                        }
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3.5 w-3.5" />
                    归档 {item.createdAt.slice(0, 10)}
                  </span>
                  <span>复盘 {item.reviewDueAt.slice(0, 10)}</span>
                </div>

                <div className="flex items-center gap-2 pt-1">
                  <TactileButton
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => onInjectCase(item)}
                  >
                    <Syringe className="h-3.5 w-3.5" />
                    热注入工作台 (Inject)
                  </TactileButton>

                  {!isReviewed && !isRefused && (
                    <TactileButton
                      variant="secondary"
                      size="sm"
                      disabled={reviewingId === item.id}
                      onClick={() => onReviewCase(item.id)}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-violet-700 dark:text-violet-300" />
                      {reviewingId === item.id ? "提炼中" : "复盘"}
                    </TactileButton>
                  )}

                  <TactileButton
                    variant="ghost"
                    size="sm"
                    className="px-2.5"
                    onClick={() =>
                      setExpandedId((prev) => (prev === item.id ? null : item.id))
                    }
                  >
                    <ChevronDown
                      className={cn(
                        "h-4 w-4 transition-transform",
                        isExpanded && "rotate-180"
                      )}
                    />
                  </TactileButton>
                </div>

                <AnimatePresence initial={false}>
                  {isExpanded && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden pt-1"
                    >
                      <ConclusionCardView card={item.card} />
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function QualityToggleGroup({
  label,
  value,
  onChange,
}: {
  label: string;
  value: QualityRating;
  onChange: (next: QualityRating) => void;
}) {
  return (
    <div className="space-y-1">
      <div className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {label}
      </div>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onChange(value === "good" ? null : "good")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 text-xs font-medium transition-colors cursor-pointer",
            value === "good"
              ? "bg-emerald-100 text-emerald-800 border-emerald-400/60 dark:bg-emerald-950/50 dark:text-emerald-200 dark:border-emerald-700/60"
              : "bg-zinc-50 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200/70 dark:border-zinc-700/60"
          )}
        >
          <ThumbsUp className="h-3.5 w-3.5" />
          好
        </button>
        <button
          type="button"
          onClick={() => onChange(value === "bad" ? null : "bad")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1 rounded-xl border py-1.5 text-xs font-medium transition-colors cursor-pointer",
            value === "bad"
              ? "bg-rose-100 text-rose-800 border-rose-300/70 dark:bg-rose-950/50 dark:text-rose-200 dark:border-rose-700/60"
              : "bg-zinc-50 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200/70 dark:border-zinc-700/60"
          )}
        >
          <ThumbsDown className="h-3.5 w-3.5" />
          差
        </button>
      </div>
    </div>
  );
}
