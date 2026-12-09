"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  KeyRound,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { TactileButton } from "@/components/ui/TactileButton";
import { ThemeToggle } from "@/components/ui/ThemeToggle";

export function LoginClient() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loadingPhase, setLoadingPhase] = useState<"verifying" | "preparing">("verifying");
  const [showJumpFallback, setShowJumpFallback] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const jumpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = password.trim();
    if (!trimmed || isSubmitting) return;

    setError(null);
    setIsSubmitting(true);
    setLoadingPhase("verifying");

    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      setLoadingPhase("preparing");
    }, 1500);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: trimmed }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (timerRef.current) clearTimeout(timerRef.current);
        setError(data.error || "口令无效");
        setIsSubmitting(false);
        return;
      }
      // Keep loading state active through navigation so button never flickers
      router.replace("/");
      router.refresh();
      // 兜底：跳转若被浏览器/网络卡住，8 秒后给出可点击的刷新出口
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
      jumpTimerRef.current = setTimeout(() => setShowJumpFallback(true), 8000);
    } catch {
      if (timerRef.current) clearTimeout(timerRef.current);
      setError("网络异常，请稍后再试");
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh w-full desktop-grid-bg bg-stone-100 dark:bg-zinc-900 flex items-center justify-center sm:p-4 transition-colors">
      <div className="relative flex min-h-dvh sm:min-h-[844px] w-full max-w-[420px] flex-col justify-between overflow-hidden bg-zinc-50 dark:bg-zinc-800 sm:rounded-[38px] sm:border sm:border-zinc-200/80 dark:sm:border-zinc-700/70 sm:shadow-[0_24px_60px_-20px_rgba(24,24,27,0.16)] p-6 transition-colors">
        <div className="flex items-center justify-between">
          <div className="h-10 w-10 rounded-2xl border border-zinc-200/80 dark:border-zinc-600/60 bg-stone-100 dark:bg-zinc-700/70 flex items-center justify-center shadow-sm">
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

          <ThemeToggle />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 360, damping: 28 }}
          className="my-auto space-y-6"
        >
          <div className="space-y-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.png"
              alt="个人决策审计系统"
              width={64}
              height={64}
              className="h-14 w-14 sm:h-16 sm:w-16 object-contain drop-shadow-sm"
            />
            <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 dark:border-zinc-600/60 bg-stone-100 dark:bg-zinc-700/70 px-3 py-1 text-xs font-medium text-zinc-600 dark:text-zinc-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-300" />
              独立账本物理隔离 · 服务端密钥托管
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50">
              个人决策审计系统
            </h1>
            <p className="text-sm text-zinc-500 dark:text-zinc-300">
              结构已搭好，验证还很薄，正在积累案例。
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/60 bg-stone-100/80 dark:bg-zinc-700/50 p-5 space-y-4 shadow-sm"
          >
            <label className="block space-y-2">
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-700 dark:text-zinc-200">
                <KeyRound className="h-4 w-4 text-zinc-500 dark:text-zinc-300" />
                输入访问口令
              </span>
              <input
                type="password"
                autoFocus
                disabled={isSubmitting}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="请输入专属访问口令"
                className="w-full min-h-12 rounded-2xl border border-zinc-300/80 dark:border-zinc-600 bg-zinc-50 dark:bg-zinc-800 px-4 py-3 text-base text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none disabled:opacity-60 disabled:cursor-not-allowed transition-opacity"
              />
            </label>

            {error && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-xl border border-rose-300/70 dark:border-rose-800/50 bg-rose-50/90 dark:bg-rose-900/30 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200"
              >
                {error}
              </motion.div>
            )}

            <TactileButton
              type="submit"
              variant="primary"
              size="lg"
              disabled={!password.trim() || isSubmitting}
              aria-busy={isSubmitting}
              className="w-full min-h-12"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin shrink-0" />
                  <span>
                    {loadingPhase === "preparing"
                      ? "正在准备账本与索引，请稍候…"
                      : "验证口令中…"}
                  </span>
                </>
              ) : (
                <>
                  <span>进入系统</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </TactileButton>

            <AnimatePresence>
              {isSubmitting && (
                <motion.p
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="text-center text-xs text-zinc-500 dark:text-zinc-300 animate-pulse"
                >
                  {loadingPhase === "preparing"
                    ? "首次登录正在初始化独立 SQLite 账本与只读书库索引…"
                    : "正在核对访问凭证…"}
                </motion.p>
              )}
            </AnimatePresence>

            {showJumpFallback && (
              <div className="space-y-2 rounded-xl border border-sky-300/70 dark:border-sky-800/50 bg-sky-50/90 dark:bg-sky-900/30 px-3 py-2.5 text-xs text-sky-900 dark:text-sky-200">
                <p className="font-medium leading-relaxed">
                  登录成功，若页面未自动跳转请手动刷新
                </p>
                <button
                  type="button"
                  onClick={() => window.location.reload()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/60 dark:border-sky-700/60 bg-white/70 dark:bg-sky-950/40 px-2.5 py-1 font-semibold hover:bg-white dark:hover:bg-sky-900/60 transition-colors"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  刷新页面
                </button>
              </div>
            )}
          </form>

          <p className="text-center text-xs leading-relaxed text-zinc-400 dark:text-zinc-500">
            内测阶段一人一库物理隔离，获取专属体验口令请私聊作者
          </p>
        </motion.div>

        <p className="text-center text-xs text-zinc-400 dark:text-zinc-500">
          每个访客口令对应独立 SQLite 账本文件，共享只读原书索引
        </p>
      </div>
    </div>
  );
}
