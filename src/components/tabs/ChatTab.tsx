"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp,
  BookOpen,
  History,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Syringe,
  X,
} from "lucide-react";
import type {
  AuditState,
  ChatMessage,
  ChatSession,
  ConclusionCard,
} from "@/lib/types";
import { TactileButton } from "@/components/ui/TactileButton";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { MarkdownView } from "@/components/ui/MarkdownView";
import { ConclusionCardView } from "@/components/chat/ConclusionCardView";
import { cn } from "@/lib/utils";

interface ChatTabProps {
  messages: ChatMessage[];
  sessions: ChatSession[];
  activeSessionId: string;
  auditState: AuditState;
  currentCard: ConclusionCard | null;
  injectedCaseTitle: string | null;
  isSending: boolean;
  isFinalized: boolean;
  isSavingCase: boolean;
  onSendMessage: (text: string) => void;
  onResetSession: () => void;
  onSelectSession: (session: ChatSession) => void;
  onClearInjectedCase: () => void;
  onCardChange: (updated: ConclusionCard) => void;
  onFinalizeCase: () => void;
}

const STEPS: Array<{ id: AuditState; label: string }> = [
  { id: "INTAKE", label: "受理" },
  { id: "CLARIFY", label: "定级" },
  { id: "DEBATE", label: "质询" },
  { id: "SYNTHESIS", label: "裁决" },
  { id: "REFINEMENT", label: "修订" },
];

const QUICK_PROMPTS = [
  "我想辞掉现在稳定的工作，用30万积蓄全职做一个AI硬件创业项目，帮我审计。",
  "朋友拉我投一个年化40%的跨境电商合伙盘子，先投5万试试，我觉得风险不大。",
  "昨晚和主管大吵一架，我现在想直接群里发长文退群离职。",
];

export function ChatTab({
  messages,
  sessions,
  activeSessionId,
  auditState,
  currentCard,
  injectedCaseTitle,
  isSending,
  isFinalized,
  isSavingCase,
  onSendMessage,
  onResetSession,
  onSelectSession,
  onClearInjectedCase,
  onCardChange,
  onFinalizeCase,
}: ChatTabProps) {
  const [input, setInput] = useState("");
  const [historyOpen, setHistoryOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
    }
  }, [messages, isSending]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isSending) return;
    setInput("");
    onSendMessage(trimmed);
  };

  const activeIdx = STEPS.findIndex((s) => s.id === auditState);

  let latestCardMsgId: string | null = null;
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i].card) {
      latestCardMsgId = messages[i].id;
      break;
    }
  }

  return (
    <div className="relative flex flex-1 min-h-0 flex-col">
      {/* Compact State Machine Strip + Separate Raw Chat History Trigger */}
      <div className="shrink-0 border-b border-zinc-200/70 dark:border-zinc-700/60 bg-zinc-50/80 dark:bg-zinc-800/75 px-3 py-2 flex items-center justify-between gap-2">
        <TactileButton
          variant="secondary"
          size="sm"
          onClick={() => setHistoryOpen(true)}
          className="h-8 px-2.5 text-xs shrink-0"
        >
          <History className="h-3.5 w-3.5" />
          对话历史
        </TactileButton>

        <div className="flex items-center gap-1 flex-1">
          {STEPS.map((step, idx) => {
            const done = idx < activeIdx;
            const current = idx === activeIdx;
            return (
              <div
                key={step.id}
                className={cn(
                  "flex-1 rounded-full px-1 py-1 text-center text-xs font-medium transition-colors",
                  current
                    ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 font-semibold shadow-sm"
                    : done
                    ? "bg-emerald-100/80 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    : "bg-stone-100 dark:bg-zinc-800 text-zinc-400 dark:text-zinc-500"
                )}
              >
                {step.label}
              </div>
            );
          })}
        </div>

        <TactileButton
          variant="ghost"
          size="sm"
          onClick={onResetSession}
          title="开启新对话"
          className="h-8 w-8 p-0 rounded-full shrink-0"
        >
          <RotateCcw className="h-4 w-4" />
        </TactileButton>
      </div>

      {/* Sliding Drawer for Raw Chat History (strictly separated from Structured Ledger Cases) */}
      <AnimatePresence>
        {historyOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setHistoryOpen(false)}
              className="absolute inset-0 z-30 bg-zinc-900/35 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className="absolute inset-y-0 left-0 z-40 w-[82%] max-w-[320px] border-r border-zinc-200/80 dark:border-zinc-700/60 bg-zinc-50 dark:bg-zinc-900 shadow-lg flex flex-col"
            >
              <div className="flex items-center justify-between border-b border-zinc-200/70 dark:border-zinc-800 px-4 py-3">
                <div>
                  <h3 className="text-base font-semibold text-zinc-800 dark:text-zinc-100">
                    原始对话历史
                  </h3>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    仅存原始上下文，不等同于账本定稿案例
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryOpen(false)}
                  className="rounded-full p-1.5 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="p-3 border-b border-zinc-200/60 dark:border-zinc-800">
                <TactileButton
                  variant="primary"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    onResetSession();
                    setHistoryOpen(false);
                  }}
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  新建原始审计对话
                </TactileButton>
              </div>

              <div className="flex-1 overflow-y-auto no-scrollbar p-3 space-y-2">
                {sessions.length === 0 ? (
                  <p className="text-sm text-zinc-500 dark:text-zinc-400 text-center py-6">
                    暂无历史对话记录
                  </p>
                ) : (
                  sessions.map((s) => (
                    <motion.button
                      key={s.id}
                      type="button"
                      whileTap={{ scale: 0.98 }}
                      onClick={() => {
                        onSelectSession(s);
                        setHistoryOpen(false);
                      }}
                      className={cn(
                        "w-full text-left rounded-2xl border p-3 space-y-1 transition-colors cursor-pointer",
                        s.id === activeSessionId
                          ? "border-zinc-400 dark:border-zinc-500 bg-stone-200/70 dark:bg-zinc-800"
                          : "border-zinc-200/70 dark:border-zinc-800 bg-stone-50/70 dark:bg-zinc-900 hover:bg-stone-100 dark:hover:bg-zinc-800/70"
                      )}
                    >
                      <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100 line-clamp-1">
                        {s.title}
                      </div>
                      <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-400">
                        <span>{s.messages.length} 条消息</span>
                        <span>{s.updatedAt.slice(5, 16).replace("T", " ")}</span>
                      </div>
                    </motion.button>
                  ))
                )}
              </div>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Injected Ledger Case Banner */}
      <AnimatePresence>
        {injectedCaseTitle && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="shrink-0 overflow-hidden border-b border-amber-300/60 dark:border-amber-700/40 bg-amber-50/90 dark:bg-amber-950/30"
          >
            <div className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
              <div className="flex items-center gap-1.5 min-w-0">
                <Syringe className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
                <span className="truncate font-medium">
                  已热注入账本案例：{injectedCaseTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={onClearInjectedCase}
                className="shrink-0 text-amber-700 dark:text-amber-300 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Scrollable Conversation Area */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-4"
      >
        {messages.length === 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4 pt-2"
          >
            <div className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-100/85 dark:bg-zinc-700/60 p-4 space-y-2.5 shadow-sm">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-rose-100/80 dark:bg-rose-900/30 border border-rose-300/60 dark:border-rose-800/45 px-3 py-1 text-xs font-semibold text-rose-800 dark:text-rose-200">
                严苛审计官已就位 · 拒绝迎合与事后合理化
              </div>
              <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 leading-snug">
                把你的处境和打算拍在桌面上。
              </h2>
              <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-300">
                结构已搭好，验证还很薄，正在积累案例。我将按 R/E/F 风险门、魔鬼质询与 T5 校验门出具 10 段式《结论卡》。
              </p>
            </div>

            <div className="space-y-2.5">
              <p className="px-1 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                快速压测示例：
              </p>
              {QUICK_PROMPTS.map((q, idx) => (
                <motion.button
                  key={idx}
                  type="button"
                  whileTap={{ scale: 0.98 }}
                  onClick={() => onSendMessage(q)}
                  className="w-full text-left rounded-2xl border border-zinc-200/80 dark:border-zinc-600 bg-stone-50 dark:bg-zinc-700/55 hover:bg-stone-100 dark:hover:bg-zinc-700 p-3.5 text-sm leading-relaxed text-zinc-700 dark:text-zinc-200 transition-colors cursor-pointer shadow-sm"
                >
                  {q}
                </motion.button>
              ))}
            </div>
          </motion.div>
        )}

        {messages.map((msg) => {
          const isUser = msg.role === "user";
          const displayCard =
            msg.id === latestCardMsgId && currentCard ? currentCard : msg.card;

          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: "spring", stiffness: 380, damping: 30 }}
              className={cn(
                "flex flex-col gap-3",
                isUser ? "items-end" : "items-start"
              )}
            >
              <div
                className={cn(
                  "max-w-[90%] rounded-2xl px-4 py-3 text-base leading-relaxed shadow-sm",
                  isUser
                    ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 font-medium rounded-br-md whitespace-pre-wrap"
                    : "bg-stone-100/90 dark:bg-zinc-700/65 text-zinc-800 dark:text-zinc-100 border border-zinc-200/70 dark:border-zinc-600/50 rounded-bl-md"
                )}
              >
                {isUser ? (
                  msg.content
                ) : (
                  <MarkdownView
                    content={msg.content}
                    className="text-[15px] text-zinc-800 dark:text-zinc-100"
                  />
                )}

                {msg.citationsUsed && msg.citationsUsed.length > 0 && (
                  <div className="mt-3 pt-2.5 border-t border-zinc-200/70 dark:border-zinc-700/60 space-y-1.5">
                    {msg.citationsUsed.map((c, idx) => (
                      <div
                        key={idx}
                        className="flex items-start gap-1.5 text-xs text-sky-800 dark:text-sky-300"
                      >
                        <BookOpen className="h-3.5 w-3.5 mt-0.5 shrink-0" />
                        <span>
                          《{c.book}》{c.chapter}：“{c.quote}”
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {displayCard && (
                <div className="w-full">
                  <ConclusionCardView
                    card={displayCard}
                    updatedFields={msg.updatedFields}
                    isFinalized={isFinalized}
                    isSaving={isSavingCase}
                    onCardChange={
                      msg.id === latestCardMsgId ? onCardChange : undefined
                    }
                    onFinalize={
                      msg.id === latestCardMsgId && !displayCard.refusal?.triggered
                        ? onFinalizeCase
                        : undefined
                    }
                  />
                </div>
              )}
            </motion.div>
          );
        })}

        {isSending && (
          <div className="space-y-2.5">
            <div className="inline-flex items-center gap-1.5 text-sm text-zinc-500 dark:text-zinc-400 px-1">
              <Sparkles className="h-4 w-4 animate-spin text-amber-600 dark:text-amber-300" />
              <span>正在检索本地书库并执行严苛审计...</span>
            </div>
            <SkeletonCard lines={3} />
          </div>
        )}
      </div>

      {/* Tactile Bottom Composer */}
      <form
        onSubmit={handleSubmit}
        className="shrink-0 border-t border-zinc-200/70 dark:border-zinc-700/60 bg-zinc-50/90 dark:bg-zinc-800/90 backdrop-blur-xl px-3 py-2.5"
      >
        <div className="flex items-end gap-2 rounded-2xl border border-zinc-300/70 dark:border-zinc-600/60 bg-stone-100/80 dark:bg-zinc-700/60 p-1.5 pl-3.5 focus-within:border-zinc-400 dark:focus-within:border-zinc-500 transition-colors">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder={
              currentCard
                ? "对结论卡有异议？直接反驳条款以触发局部修订..."
                : "输入你的决策处境、金额、可逆性与顾虑..."
            }
            className="flex-1 resize-none bg-transparent py-1.5 text-base text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none max-h-28"
          />
          <TactileButton
            type="submit"
            variant="primary"
            size="sm"
            disabled={!input.trim() || isSending}
            className="h-9 w-9 p-0 rounded-xl shrink-0"
          >
            <ArrowUp className="h-4 w-4" />
          </TactileButton>
        </div>
      </form>
    </div>
  );
}
