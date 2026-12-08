"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertOctagon,
  BookMarked,
  BookX,
  BrainCircuit,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FlaskConical,
  HelpCircle,
  Lock,
  ShieldAlert,
  Sparkles,
  Unlock,
  Workflow,
} from "lucide-react";
import type {
  BlindSpotProfile,
  DecisionRule,
  RuleSourceKind,
  RuleStatus,
} from "@/lib/types";
import {
  HONEST_LIBRARY_CORPUS_SUMMARY,
  RULE_CATEGORIES,
  RULE_SOURCE_TYPES,
} from "@/lib/rule-taxonomy";
import { AccordionItem } from "@/components/ui/AccordionItem";
import { TactileButton } from "@/components/ui/TactileButton";
import { TermBadge } from "@/components/ui/TermBadge";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { cn } from "@/lib/utils";

interface RulesTabProps {
  rules: DecisionRule[];
  blindSpots: BlindSpotProfile[];
  isLoading: boolean;
  isRunningHermes: boolean;
  onTriggerHermes: () => void;
  onUpdateRuleStatus: (ruleId: string, status: RuleStatus) => void;
  isMaster?: boolean;
}

const RULE_STATUS_META: Record<
  RuleStatus,
  {
    style: string;
    icon: React.ComponentType<{ className?: string }>;
    /** 展示名（历史值需要换名时使用） */
    label?: string;
  }
> = {
  待验证: {
    style:
      "bg-zinc-100 text-zinc-700 border-zinc-300/70 dark:bg-zinc-700/70 dark:text-zinc-200 dark:border-zinc-600/60",
    icon: Clock,
  },
  推的: {
    style:
      "bg-violet-100/80 text-violet-800 border-violet-300/60 border-dashed dark:bg-violet-900/30 dark:text-violet-200 dark:border-violet-700/50",
    icon: HelpCircle,
  },
  试运行: {
    style:
      "bg-amber-100/80 text-amber-800 border-amber-300/60 dark:bg-amber-900/30 dark:text-amber-200 dark:border-amber-700/50",
    icon: FlaskConical,
  },
  原著已溯源: {
    style:
      "bg-emerald-100/85 text-emerald-800 border-emerald-400/60 dark:bg-emerald-900/30 dark:text-emerald-200 dark:border-emerald-700/50",
    icon: CheckCircle2,
  },
  // 历史账本里仍存旧值，展示口径统一为「原著已溯源」（区别于实战验证）
  已验证有效: {
    style:
      "bg-emerald-100/85 text-emerald-800 border-emerald-400/60 dark:bg-emerald-900/30 dark:text-emerald-200 dark:border-emerald-700/50",
    icon: CheckCircle2,
  },
  已证伪待修: {
    style:
      "bg-rose-100/85 text-rose-800 border-rose-300/70 dark:bg-rose-900/30 dark:text-rose-200 dark:border-rose-800/45",
    icon: AlertOctagon,
  },
};

const SOURCE_KIND_META: Record<
  RuleSourceKind,
  {
    style: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  有逐字原话: {
    style:
      "bg-sky-100/80 text-sky-900 border-sky-300/60 dark:bg-sky-900/30 dark:text-sky-200 dark:border-sky-700/50",
    icon: BookMarked,
  },
  "无原话·流程规则": {
    style:
      "bg-stone-200/80 text-stone-800 border-stone-300/70 dark:bg-zinc-700/75 dark:text-zinc-200 dark:border-zinc-600/60",
    icon: Workflow,
  },
  有出处但书未获取: {
    style:
      "bg-amber-100/85 text-amber-900 border-amber-400/60 border-dashed dark:bg-amber-900/30 dark:text-amber-200 dark:border-amber-700/50",
    icon: BookX,
  },
};

const ALL_RULE_STATUSES: RuleStatus[] = [
  "待验证",
  "推的",
  "试运行",
  "原著已溯源",
  "已验证有效",
  "已证伪待修",
];

export function RulesTab({
  rules,
  blindSpots,
  isLoading,
  isRunningHermes,
  onTriggerHermes,
  onUpdateRuleStatus,
  isMaster = true,
}: RulesTabProps) {
  const [sourceFilter, setSourceFilter] = useState<"all" | RuleSourceKind>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [categoriesOpen, setCategoriesOpen] = useState<boolean>(false);
  const [unlockedRuleIds, setUnlockedRuleIds] = useState<Record<string, boolean>>({});

  const standardClasses = useMemo(
    () => RULE_CATEGORIES.filter((c) => c.group === "standard"),
    []
  );
  const crossCuttingClasses = useMemo(
    () => RULE_CATEGORIES.filter((c) => c.group === "crosscutting"),
    []
  );

  const activeCategoryObj = useMemo(
    () => RULE_CATEGORIES.find((c) => c.id === categoryFilter) ?? null,
    [categoryFilter]
  );

  const filtered = useMemo(() => {
    return rules.filter((r) => {
      if (sourceFilter !== "all" && r.sourceKind !== sourceFilter) {
        return false;
      }
      if (activeCategoryObj) {
        const num = r.code?.replace(/^R-/, "") ?? "";
        return activeCategoryObj.ruleNumbers.includes(num);
      }
      return true;
    });
  }, [rules, sourceFilter, activeCategoryObj]);

  const toggleUnlock = (ruleId: string) => {
    setUnlockedRuleIds((prev) => ({ ...prev, [ruleId]: !prev[ruleId] }));
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-4">
      {/* Architecture Truth Banner: Layer vs. Rule Relationship + Honest 47/19/27 Book Stats */}
      <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-100/85 dark:bg-zinc-700/60 p-3.5 space-y-2 shadow-sm">
        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
          层级与规则分布实况（仅 L0 / L4 / L5 存规则编号）
        </div>
        <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
          L4 书库（R-001–054、R-056–062 共 61 条）· L0 流程（R-055、R-063–064 共 3 条）· L5 校验门（R-065–069 共 5 条）。其余层级仅调用规则、不存编号。
        </p>
        <div className="rounded-xl border border-zinc-200/70 dark:border-zinc-600/50 bg-zinc-50/80 dark:bg-zinc-800/70 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200">
          {HONEST_LIBRARY_CORPUS_SUMMARY}
        </div>
      </div>

      {/* Hermes Blind-Spot Profile Card */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-3xl border border-violet-200/80 dark:border-violet-700/45 bg-violet-50/70 dark:bg-violet-900/20 p-4 space-y-3 shadow-sm"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BrainCircuit className="h-4 w-4 text-violet-700 dark:text-violet-300" />
            <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
              Hermes 反思记忆与盲区画像
            </h2>
          </div>
          <TactileButton
            variant="secondary"
            size="sm"
            disabled={isRunningHermes}
            onClick={onTriggerHermes}
            className="h-8 px-3 text-xs"
          >
            <Sparkles className="h-3.5 w-3.5 text-violet-700 dark:text-violet-300" />
            {isRunningHermes ? "提炼中..." : "反思提炼"}
          </TactileButton>
        </div>

        {blindSpots.length === 0 ? (
          <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
            暂无已记录的认知盲区。归档决策并进入 T+7 复盘后，Hermes 记忆层将自动提炼高频盲区与「推的」规则。
          </p>
        ) : (
          <div className="space-y-2">
            {blindSpots.map((spot) => (
              <div
                key={spot.id}
                className="rounded-2xl border border-zinc-200/70 dark:border-zinc-600/50 bg-zinc-50/80 dark:bg-zinc-800/70 p-3 space-y-1"
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-violet-900 dark:text-violet-200">
                    {spot.patternName}
                  </span>
                  <span className="rounded-full bg-violet-100 dark:bg-violet-900/40 px-2.5 py-0.5 text-xs text-violet-800 dark:text-violet-200">
                    触发 {spot.occurrences} 次
                  </span>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-snug">
                  {spot.description}
                </p>
              </div>
            ))}
          </div>
        )}
      </motion.div>

      {/* 3 Exact Source Type Filters */}
      <div className="space-y-1.5">
        <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-0.5">
          按来源类型筛选（严格三分法）：
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setSourceFilter("all")}
            className={cn(
              "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
              sourceFilter === "all"
                ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900"
                : "bg-stone-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-200 border border-zinc-200/70 dark:border-zinc-600/50"
            )}
          >
            全部 ({rules.length})
          </button>
          {RULE_SOURCE_TYPES.map((sk) => {
            const count = rules.filter((r) => r.sourceKind === sk).length;
            return (
              <button
                key={sk}
                type="button"
                onClick={() => setSourceFilter(sk)}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                  sourceFilter === sk
                    ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900"
                    : "bg-stone-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-200 border border-zinc-200/70 dark:border-zinc-600/50"
                )}
              >
                [{sk}] ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* 14 Standard Classes (Collapsed by Default) + 2 Separate Cross-Cutting Gates */}
      <div className="space-y-2">
        <div className="overflow-hidden rounded-2xl border border-zinc-200/70 dark:border-zinc-600/50 bg-stone-50/90 dark:bg-zinc-700/50 shadow-sm">
          <div className="flex items-center justify-between px-3.5 py-2.5">
            <button
              type="button"
              onClick={() => setCategoriesOpen((prev) => !prev)}
              className="flex flex-1 items-center justify-between gap-2 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
                  14 标准类目 (非对称真实映射)
                </span>
                {activeCategoryObj && activeCategoryObj.group === "standard" && (
                  <span className="rounded-full bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 px-2 py-0.5 text-[11px] font-medium">
                    {activeCategoryObj.label}
                  </span>
                )}
              </div>
              <span className="shrink-0 text-zinc-500 dark:text-zinc-300">
                {categoriesOpen ? (
                  <ChevronUp className="h-4 w-4" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
              </span>
            </button>
            {categoryFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className="ml-2 shrink-0 text-xs font-medium text-zinc-500 dark:text-zinc-300 underline cursor-pointer"
              >
                重置
              </button>
            )}
          </div>

          <AnimatePresence initial={false}>
            {categoriesOpen && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 32 }}
                className="overflow-hidden"
              >
                <div className="border-t border-zinc-200/60 dark:border-zinc-600/50 p-3 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("ALL")}
                    className={cn(
                      "rounded-xl px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                      categoryFilter === "ALL"
                        ? "bg-zinc-800 text-zinc-50 border-zinc-800 dark:bg-zinc-200 dark:text-zinc-900 dark:border-zinc-200"
                        : "bg-stone-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-200 border-zinc-200/70 dark:border-zinc-600/50"
                    )}
                  >
                    全类目
                  </button>
                  {standardClasses.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={cn(
                        "rounded-xl px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                        categoryFilter === cat.id
                          ? "bg-zinc-800 text-zinc-50 border-zinc-800 dark:bg-zinc-200 dark:text-zinc-900 dark:border-zinc-200"
                          : "bg-stone-100 dark:bg-zinc-700/70 text-zinc-600 dark:text-zinc-200 border-zinc-200/70 dark:border-zinc-600/50"
                      )}
                    >
                      {cat.label} ({cat.ruleNumbers.length})
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* 2 Cross-Cutting Gates kept strictly separate */}
        <div className="pt-0.5 space-y-1">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400 px-0.5">
            横切闸门（独立于14类）：
          </div>
          <div className="flex flex-wrap gap-1.5">
            {crossCuttingClasses.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={cn(
                  "rounded-xl px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer border",
                  categoryFilter === cat.id
                    ? "bg-amber-700 text-zinc-50 border-amber-700 dark:bg-amber-400 dark:text-zinc-900 dark:border-amber-400"
                    : "bg-amber-50/80 dark:bg-amber-900/25 text-amber-900 dark:text-amber-200 border-amber-300/60 dark:border-amber-700/50"
                )}
              >
                {cat.label} ({cat.ruleNumbers.length})
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="px-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
        {isMaster
          ? "主账本状态修改仅保存在本地主库，不影响访客独立账本"
          : "状态修改仅保存在你的独立账本内，不影响其他用户"}
      </div>

      {/* Accordion Rules List */}
      {isLoading ? (
        <div className="space-y-3">
          <SkeletonCard lines={2} />
          <SkeletonCard lines={2} />
        </div>
      ) : (
        <div className="space-y-3 pb-4">
          {filtered.map((rule) => {
            const statusMeta =
              RULE_STATUS_META[rule.ruleStatus] ?? RULE_STATUS_META["待验证"];
            const StatusIcon = statusMeta.icon;
            const sourceMeta = SOURCE_KIND_META[rule.sourceKind];
            const SourceIcon = sourceMeta.icon;
            const isTriggerLocked =
              rule.triggerOnly && !unlockedRuleIds[rule.id];

            const displayTitle = isTriggerLocked
              ? `${rule.code ?? ""} · [触发式规则已锁定 · 《${rule.bookRef ?? "特殊书目"}》]`
              : rule.code
              ? `${rule.code} · ${rule.oneLine}`
              : rule.title;

            const displaySubtitle = isTriggerLocked
              ? "点击展开查看前置解锁条件，确认条件成立后方可阅读正文"
              : `适用：${rule.appliesTo || "通用"} · 失效：${rule.falsifiedWhen}`;

            return (
              <AccordionItem
                key={rule.id}
                defaultOpen={false}
                title={displayTitle}
                subtitle={displaySubtitle}
                badge={
                  <div className="flex flex-wrap items-center gap-1.5">
                    <TermBadge
                      term={`L${rule.layer}`}
                      className="rounded-full border border-zinc-300/70 dark:border-zinc-500/50 bg-zinc-100 dark:bg-zinc-600/60 px-2 py-0.5 text-xs font-semibold text-zinc-700 dark:text-zinc-100"
                    >
                      L{rule.layer}
                    </TermBadge>
                    <TermBadge
                      term={rule.sourceKind}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium",
                        sourceMeta.style
                      )}
                    >
                      <SourceIcon className="h-3 w-3" />
                      [{rule.sourceKind}]
                    </TermBadge>
                    <TermBadge
                      term={
                        rule.ruleStatus === "已验证有效" &&
                        rule.sourceKind === "有逐字原话"
                          ? "原著已溯源"
                          : statusMeta.label ?? rule.ruleStatus
                      }
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold",
                        statusMeta.style
                      )}
                    >
                      <StatusIcon className="h-3 w-3" />
                      {rule.ruleStatus === "已验证有效" &&
                      rule.sourceKind === "有逐字原话"
                        ? "原著已溯源"
                        : statusMeta.label ?? rule.ruleStatus}
                    </TermBadge>
                    {rule.triggerOnly && (
                      <TermBadge
                        term="触发锁定"
                        className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/90 dark:bg-amber-900/30 px-2 py-0.5 text-xs font-medium text-amber-900 dark:text-amber-200"
                      >
                        <Lock className="h-3 w-3" />
                        触发锁定
                      </TermBadge>
                    )}
                  </div>
                }
              >
                {/* Section 6: Trigger Books UI Constraint */}
                {rule.triggerOnly && (
                  <div className="rounded-2xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/85 dark:bg-amber-900/25 p-3 space-y-2.5">
                    <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
                      <ShieldAlert className="h-4 w-4 mt-0.5 shrink-0" />
                      <div>
                        <div className="font-semibold">
                          前置解锁条件（《{rule.bookRef}》触发式规则）：
                        </div>
                        <p className="mt-0.5 leading-relaxed">
                          {rule.unlockCondition ||
                            "仅在特定非对称博弈或风险异常条件成立时调用，禁止以策略有效为由突破法律、授权与既有承诺。"}
                        </p>
                      </div>
                    </div>

                    <TactileButton
                      variant={isTriggerLocked ? "primary" : "secondary"}
                      size="sm"
                      className="w-full"
                      onClick={() => toggleUnlock(rule.id)}
                    >
                      {isTriggerLocked ? (
                        <>
                          <Unlock className="h-3.5 w-3.5" />
                          确认条件成立 · 解锁查看规则正文
                        </>
                      ) : (
                        <>
                          <Lock className="h-3.5 w-3.5" />
                          重新锁定规则正文
                        </>
                      )}
                    </TactileButton>
                  </div>
                )}

                {/* Hide actual rule text until unlocked for Trigger Books */}
                {!isTriggerLocked && (
                  <>
                    <p className="text-sm leading-relaxed text-zinc-700 dark:text-zinc-100">
                      {rule.oneLine}
                    </p>

                    <div className="space-y-1.5 pt-1">
                      <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                        切换规则验证状态：
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {ALL_RULE_STATUSES.map((st) => {
                          const stMeta = RULE_STATUS_META[st];
                          const active = rule.ruleStatus === st;
                          return (
                            <button
                              key={st}
                              type="button"
                              onClick={() => onUpdateRuleStatus(rule.id, st)}
                              className={cn(
                                "rounded-full border px-2.5 py-1 text-xs font-medium transition-all cursor-pointer",
                                active
                                  ? stMeta.style
                                  : "border-zinc-200/70 dark:border-zinc-600/50 bg-zinc-50 dark:bg-zinc-800 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                              )}
                            >
                              {st}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl bg-zinc-100/80 dark:bg-zinc-800/70 border border-zinc-200/60 dark:border-zinc-600/50 p-3 space-y-1 text-xs">
                      <div className="text-zinc-600 dark:text-zinc-200">
                        <span className="font-semibold">适用类：</span>
                        {rule.appliesTo || "通用"}
                      </div>
                      <div className="text-zinc-600 dark:text-zinc-200">
                        <span className="font-semibold">失效条件：</span>
                        {rule.falsifiedWhen}
                      </div>
                      <div className="text-zinc-500 dark:text-zinc-300">
                        状态标签：{rule.state}
                        {rule.chapter ? ` · 章节：${rule.chapter}` : ""}
                      </div>
                    </div>

                    {rule.sourceKind === "有出处但书未获取" && (
                      <div className="rounded-xl border border-amber-300/70 dark:border-amber-700/50 bg-amber-50/80 dark:bg-amber-900/25 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                        提示：原书《{rule.bookRef}》尚未获取入库，本条属候选转述，不可作为实证引文使用。
                      </div>
                    )}

                    {rule.sourceKind === "无原话·流程规则" && (
                      <div className="rounded-xl border border-stone-300/70 dark:border-zinc-600/60 bg-stone-100 dark:bg-zinc-800/70 p-2.5 text-xs text-stone-700 dark:text-zinc-200">
                        系统自有流程规则（L{rule.layer}），无原书出处，禁止当书库引文引用。
                      </div>
                    )}

                    {rule.verbatimQuote && rule.sourceKind === "有逐字原话" && (
                      <div className="flex items-start gap-2 rounded-xl border border-sky-200/70 dark:border-sky-700/50 bg-sky-50/70 dark:bg-sky-900/25 p-3 text-xs text-sky-900 dark:text-sky-200">
                        <BookMarked className="h-4 w-4 mt-0.5 shrink-0 text-sky-700 dark:text-sky-300" />
                        <div>
                          <span className="font-semibold">
                            {rule.bookRef ? `《${rule.bookRef}》` : "原书依据"}：
                          </span>
                          “{rule.verbatimQuote}”
                        </div>
                      </div>
                    )}
                  </>
                )}
              </AccordionItem>
            );
          })}
        </div>
      )}
    </div>
  );
}
