"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  MessageSquareWarning,
  BookOpenCheck,
  Archive,
  ShieldAlert,
} from "lucide-react";
import type { TabId } from "@/lib/types";
import { cn } from "@/lib/utils";

interface BottomNavProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  badges?: Partial<Record<TabId, number>>;
}

const NAV_ITEMS: Array<{
  id: TabId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "chat", label: "工作台", icon: MessageSquareWarning },
  { id: "rules", label: "规则", icon: BookOpenCheck },
  { id: "ledger", label: "账本", icon: Archive },
  { id: "settings", label: "安全", icon: ShieldAlert },
];

export function BottomNav({
  activeTab,
  onSelectTab,
  badges = {},
}: BottomNavProps) {
  return (
    <nav
      aria-label="主导航"
      className="relative z-30 shrink-0 border-t border-zinc-200/70 dark:border-zinc-700/60 bg-zinc-50/90 dark:bg-zinc-800/90 backdrop-blur-xl px-2 pt-1.5 pb-[max(0.6rem,env(safe-area-inset-bottom))]"
    >
      <div className="grid grid-cols-4 gap-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          const badge = badges[item.id];

          return (
            <motion.button
              key={item.id}
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => onSelectTab(item.id)}
              className={cn(
                "relative flex flex-col items-center justify-center gap-1 rounded-2xl py-2 transition-colors cursor-pointer select-none",
                isActive
                  ? "text-zinc-900 dark:text-zinc-100"
                  : "text-zinc-400 dark:text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300"
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="activeTabPill"
                  transition={{ type: "spring", stiffness: 480, damping: 34 }}
                  className="absolute inset-0 rounded-2xl bg-stone-200/70 dark:bg-zinc-700/75 border border-zinc-300/50 dark:border-zinc-600/60 shadow-sm"
                />
              )}
              <span className="relative z-10">
                <Icon className="h-5 w-5" />
                {typeof badge === "number" && badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-[16px] rounded-full bg-amber-600/85 dark:bg-amber-500/85 text-zinc-50 text-[10px] font-bold flex items-center justify-center px-1">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </span>
              <span className="relative z-10 text-xs font-medium tracking-tight">
                {item.label}
              </span>
            </motion.button>
          );
        })}
      </div>
    </nav>
  );
}
