"use client";

import React from "react";
import { motion } from "framer-motion";
import { Loader2, LogOut } from "lucide-react";
import type { AuditState, LlmProvider, TabId } from "@/lib/types";
import { BottomNav } from "./BottomNav";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

interface MobileShellProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
  auditState: AuditState;
  provider: LlmProvider;
  accountLabel?: string;
  onLogout?: () => void;
  isLoggingOut?: boolean;
  badges?: Partial<Record<TabId, number>>;
  children: React.ReactNode;
}

const STATE_LABEL: Record<AuditState, string> = {
  INTAKE: "阶段1 · 事实受理",
  CLARIFY: "阶段2 · 风险定级",
  DEBATE: "阶段3 · 魔鬼质询",
  SYNTHESIS: "阶段4 · 结论卡",
  REFINEMENT: "阶段5 · 局部修订",
};

const PROVIDER_LABEL: Record<LlmProvider, string> = {
  deepseek: "DeepSeek",
  claude: "Claude",
  gemini: "Gemini",
  "local-auditor": "本地书库",
};

export function MobileShell({
  activeTab,
  onSelectTab,
  auditState,
  provider,
  accountLabel,
  onLogout,
  isLoggingOut = false,
  badges,
  children,
}: MobileShellProps) {
  return (
    <div className="min-h-dvh w-full desktop-grid-bg bg-stone-100 dark:bg-zinc-900 flex items-center justify-center sm:p-4 transition-colors">
      {/* Mobile-first 390x844 viewport container: strictly NO left/right split screens */}
      <div
        data-mobile-shell
        className="relative flex h-dvh sm:h-[844px] w-full max-w-[420px] flex-col overflow-hidden bg-zinc-50 dark:bg-zinc-800 sm:rounded-[38px] sm:border sm:border-zinc-200/80 dark:sm:border-zinc-700/70 sm:shadow-[0_24px_60px_-20px_rgba(24,24,27,0.16)] dark:sm:shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] transition-colors"
      >
        {/* Top Glass Header with Minimalist SVG Logo + Prominent Sun/Moon Toggle */}
        <header className="relative z-20 shrink-0 border-b border-zinc-200/70 dark:border-zinc-700/60 bg-zinc-50/90 dark:bg-zinc-800/90 backdrop-blur-xl px-4 pt-3 pb-2.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              {/* Minimalist Geometric Aperture/Scale SVG Logo */}
              <div className="h-9 w-9 shrink-0 rounded-2xl border border-zinc-200/80 dark:border-zinc-600/60 bg-stone-100 dark:bg-zinc-700/70 flex items-center justify-center shadow-sm">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  className="h-5 w-5 text-zinc-700 dark:text-zinc-200"
                  aria-label="Decision System Logo"
                >
                  <circle
                    cx="12"
                    cy="12"
                    r="8.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                  />
                  <path
                    d="M7.5 13.5L12 7.5L16.5 13.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M6.5 16.5H17.5"
                    stroke="currentColor"
                    strokeWidth="1.6"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-medium rounded-full border border-zinc-200/80 dark:border-zinc-600/60 bg-stone-100 dark:bg-zinc-700/70 px-2.5 py-0.5 text-zinc-600 dark:text-zinc-200">
                    {activeTab === "chat"
                      ? STATE_LABEL[auditState]
                      : activeTab === "rules"
                      ? "规则与状态"
                      : activeTab === "ledger"
                      ? "账本复盘"
                      : "安全与配置"}
                  </span>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 truncate">
                    {PROVIDER_LABEL[provider]}
                    {accountLabel ? ` · ${accountLabel}` : ""}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {onLogout && (
                <motion.button
                  type="button"
                  whileTap={isLoggingOut ? undefined : { scale: 0.94 }}
                  disabled={isLoggingOut}
                  aria-busy={isLoggingOut}
                  onClick={onLogout}
                  title="切换账号 / 退出登录"
                  className="inline-flex min-h-12 min-w-12 items-center justify-center gap-1.5 rounded-full border border-zinc-200/80 dark:border-zinc-700/70 bg-zinc-100/90 dark:bg-zinc-700/60 px-3 text-xs font-medium text-zinc-600 dark:text-zinc-200 hover:text-zinc-900 dark:hover:text-zinc-50 transition-colors cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  {isLoggingOut ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
                      <span>退出中…</span>
                    </>
                  ) : (
                    <LogOut className="h-4 w-4" />
                  )}
                </motion.button>
              )}
              <ThemeToggle />
            </div>
          </div>

          {/* Mandatory Subtitle */}
          <p className="text-xs font-medium text-zinc-500 dark:text-zinc-400 tracking-tight pl-0.5">
            结构已搭好，验证还很薄，正在积累案例。
          </p>
        </header>

        {/* Main Viewport Content */}
        <main className="relative flex-1 min-h-0 overflow-hidden flex flex-col">
          {children}
        </main>

        {/* Persistent Bottom Navigation */}
        <BottomNav
          activeTab={activeTab}
          onSelectTab={onSelectTab}
          badges={badges}
        />
      </div>
    </div>
  );
}
