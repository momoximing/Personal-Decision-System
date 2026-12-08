"use client";

import React from "react";
import { cn } from "@/lib/utils";
import type { ConclusionCard } from "@/lib/types";
import { TermBadge } from "@/components/ui/TermBadge";

interface RiskBadgeProps {
  tier: ConclusionCard["tier"];
  compact?: boolean;
}

const levelMap = {
  0: {
    label: "T0 · 禁令拒绝",
    style:
      "bg-rose-100/85 text-rose-800 border-rose-300/60 dark:bg-rose-900/30 dark:text-rose-200/90 dark:border-rose-800/40",
    dot: "bg-rose-600 dark:bg-rose-400/80",
  },
  1: {
    label: "T1 · 低风险可控",
    style:
      "bg-emerald-100/75 text-emerald-800 border-emerald-300/50 dark:bg-emerald-900/30 dark:text-emerald-200/90 dark:border-emerald-800/40",
    dot: "bg-emerald-600 dark:bg-emerald-400/80",
  },
  2: {
    label: "T2 · 审慎评估",
    style:
      "bg-amber-100/80 text-amber-800 border-amber-300/60 dark:bg-amber-900/30 dark:text-amber-200/90 dark:border-amber-800/40",
    dot: "bg-amber-600 dark:bg-amber-400/80",
  },
  3: {
    label: "T3 · 高危不可逆",
    style:
      "bg-rose-100/85 text-rose-800 border-rose-300/60 dark:bg-rose-900/30 dark:text-rose-200/90 dark:border-rose-800/40",
    dot: "bg-rose-600 dark:bg-rose-400/80",
  },
};

const doorMap = {
  Type1: {
    label: "一号门 · 不可逆",
    style:
      "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-900/25 dark:text-rose-200/85 dark:border-rose-800/35",
  },
  Type2: {
    label: "二号门 · 可逆试错",
    style:
      "bg-stone-100 text-stone-700 border-stone-300/70 dark:bg-zinc-700/70 dark:text-zinc-200 dark:border-zinc-600/60",
  },
};

const arousalMap = {
  cold: {
    label: "冷静态 Cold",
    style:
      "bg-zinc-100 text-zinc-700 border-zinc-200/80 dark:bg-zinc-700/70 dark:text-zinc-200 dark:border-zinc-600/60",
  },
  warm: {
    label: "升温态 Warm",
    style:
      "bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-900/25 dark:text-amber-200/90 dark:border-amber-800/35",
  },
  hot: {
    label: "热唤醒 Hot",
    style:
      "bg-rose-100/75 text-rose-800 border-rose-300/60 dark:bg-rose-900/30 dark:text-rose-200/90 dark:border-rose-800/40",
  },
};

export function RiskBadge({ tier, compact = false }: RiskBadgeProps) {
  const lvl = levelMap[tier.level];
  const door = doorMap[tier.door];
  const arousal = arousalMap[tier.arousal];

  const tierTermKey = tier.level === 0 ? "T0" : `T${tier.level}-tier`;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <TermBadge
        term={tierTermKey}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
          lvl.style
        )}
      >
        <span className={cn("h-2 w-2 rounded-full", lvl.dot)} />
        {lvl.label}
      </TermBadge>
      <TermBadge
        term={tier.door}
        className={cn(
          "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium",
          door.style
        )}
      >
        {compact ? tier.door : door.label}
      </TermBadge>
      <TermBadge
        term={tier.arousal}
        className={cn(
          "inline-flex items-center rounded-full border px-2.5 py-1 text-xs font-medium",
          arousal.style
        )}
      >
        {compact ? tier.arousal : arousal.label}
      </TermBadge>
    </div>
  );
}
