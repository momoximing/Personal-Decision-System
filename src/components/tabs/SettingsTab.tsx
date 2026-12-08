"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  BookOpen,
  Check,
  Database,
  FileUp,
  Flame,
  KeyRound,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wallet,
} from "lucide-react";
import type { AppSettings, BookIndexStats, LlmProvider } from "@/lib/types";
import type { ExtractedRuleCandidate } from "@/lib/mcp/book-extractor";
import { EMERGENCY_WALL_CARDS } from "@/lib/wall-cards";
import { TactileButton } from "@/components/ui/TactileButton";
import { cn } from "@/lib/utils";

interface SettingsTabProps {
  settings: AppSettings;
  envConfigured?: { deepseek: boolean; claude: boolean; gemini: boolean };
  bookStats: BookIndexStats | null;
  isMaster?: boolean;
  isSaving: boolean;
  isReindexing: boolean;
  onSaveSettings: (next: AppSettings) => Promise<void>;
  onReindexBooks: (directory: string) => Promise<void>;
  onRulesUpdated: () => Promise<void>;
  onBooksUpdated: () => Promise<void>;
}

const PROVIDERS: Array<{ id: LlmProvider; label: string; desc: string }> = [
  { id: "deepseek", label: "DeepSeek", desc: "OpenAI 兼容接口" },
  { id: "claude", label: "Claude", desc: "Anthropic Messages" },
  { id: "gemini", label: "Gemini", desc: "Google GenAI REST" },
  { id: "local-auditor", label: "本地书库", desc: "零密钥离线审计" },
];

export function SettingsTab({
  settings,
  envConfigured = { deepseek: false, claude: false, gemini: false },
  bookStats,
  isMaster = true,
  isSaving,
  isReindexing,
  onSaveSettings,
  onReindexBooks,
  onRulesUpdated,
  onBooksUpdated,
}: SettingsTabProps) {
  const [subTab, setSubTab] = useState<"wall" | "mcp">("wall");
  const [draft, setDraft] = useState<AppSettings>(settings);
  const [savedNotice, setSavedNotice] = useState(false);

  // Real-time Book Parsing & Viewpoint Extraction state
  const [isIngesting, setIsIngesting] = useState(false);
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSavingExtracted, setIsSavingExtracted] = useState(false);
  const [ingestedBook, setIngestedBook] = useState<{
    bookId: string;
    title: string;
    chunkCount: number;
    titleSource: string;
  } | null>(null);
  const [candidates, setCandidates] = useState<ExtractedRuleCandidate[]>([]);
  const [selectedIdx, setSelectedIdx] = useState<Record<number, boolean>>({});
  const [extractMode, setExtractMode] = useState<string | null>(null);
  const [parseStatusMsg, setParseStatusMsg] = useState<string | null>(null);

  React.useEffect(() => {
    setDraft(settings);
  }, [settings]);

  const handleSave = async () => {
    await onSaveSettings(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleBookUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsIngesting(true);
    setParseStatusMsg(null);
    setCandidates([]);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/books/ingest", {
        method: "POST",
        body: form,
      });
      const data = await res.json();
      if (!res.ok) {
        setParseStatusMsg(data.error || "上传解析失败");
        return;
      }
      setIngestedBook(data);
      setParseStatusMsg(
        `已完成 FTS5 分块入库：《${data.title}》（${data.chunkCount} 段，书名来源：${
          data.titleSource === "mcp-llm" ? "MCP LLM 识别" : "文本启发式识别"
        }）`
      );
      await onBooksUpdated();
    } finally {
      setIsIngesting(false);
      e.target.value = "";
    }
  };

  const handleExtractViewpoints = async () => {
    if (!ingestedBook) return;
    setIsExtracting(true);
    setParseStatusMsg(null);
    try {
      const res = await fetch("/api/books/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookId: ingestedBook.bookId, maxRules: 5 }),
      });
      const data = await res.json();
      if (!res.ok) {
        setParseStatusMsg(data.error || "观点提取失败");
        return;
      }
      const list: ExtractedRuleCandidate[] = data.candidates ?? [];
      setCandidates(list);
      setExtractMode(data.mode);
      const initialSel: Record<number, boolean> = {};
      list.forEach((_, idx) => {
        initialSel[idx] = true;
      });
      setSelectedIdx(initialSel);
    } finally {
      setIsExtracting(false);
    }
  };

  const handleSaveExtractedRules = async () => {
    const chosen = candidates.filter((_, idx) => selectedIdx[idx]);
    if (chosen.length === 0) return;
    setIsSavingExtracted(true);
    try {
      const res = await fetch("/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: chosen }),
      });
      const data = await res.json();
      if (res.ok) {
        setParseStatusMsg(
          `已保存 ${data.insertedCount} 条规则至「规则」页（${(
            data.codes ?? []
          ).join(", ")}）`
        );
        setCandidates([]);
        await onRulesUpdated();
      } else {
        setParseStatusMsg(data.error || "保存规则失败");
      }
    } finally {
      setIsSavingExtracted(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-3.5 py-4 space-y-4">
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-zinc-200/80 dark:border-zinc-700/60 bg-stone-100/90 dark:bg-zinc-800/80 p-1">
        <button
          type="button"
          onClick={() => setSubTab("wall")}
          className={cn(
            "rounded-xl py-2 text-sm font-medium transition-colors cursor-pointer",
            subTab === "wall"
              ? "bg-rose-100/90 text-rose-900 border border-rose-300/60 dark:bg-rose-900/30 dark:text-rose-200 dark:border-rose-800/45 shadow-sm"
              : "text-zinc-500 dark:text-zinc-300 hover:text-zinc-800 dark:hover:text-zinc-100"
          )}
        >
          安全熔断墙（离线）
        </button>
        <button
          type="button"
          onClick={() => setSubTab("mcp")}
          className={cn(
            "rounded-xl py-2 text-sm font-medium transition-colors cursor-pointer",
            subTab === "mcp"
              ? "bg-zinc-800 text-zinc-50 dark:bg-zinc-200 dark:text-zinc-900 font-semibold shadow-sm"
              : "text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200"
          )}
        >
          MCP 与书库
        </button>
      </div>

      {subTab === "wall" ? (
        <div className="space-y-3 pb-4">
          <div className="rounded-2xl border border-zinc-200/70 dark:border-zinc-700/60 bg-stone-100/80 dark:bg-zinc-800/70 px-3.5 py-2.5 text-sm text-zinc-600 dark:text-zinc-300 leading-relaxed">
            以下静态应急「壁卡」内置于客户端，断网或后台异常时仍可瞬时离线渲染。
          </div>

          {EMERGENCY_WALL_CARDS.map((card) => {
            const Icon =
              card.severity === "critical"
                ? Flame
                : card.severity === "financial"
                ? Wallet
                : Activity;
            const tone =
              card.severity === "critical"
                ? "border-rose-300/60 dark:border-rose-800/40 bg-rose-50/75 dark:bg-rose-900/20"
                : card.severity === "financial"
                ? "border-amber-300/60 dark:border-amber-800/40 bg-amber-50/75 dark:bg-amber-900/20"
                : "border-sky-300/60 dark:border-sky-800/40 bg-sky-50/75 dark:bg-sky-900/20";
            const badgeTone =
              card.severity === "critical"
                ? "bg-rose-100/90 text-rose-800 border-rose-300/70 dark:bg-rose-900/40 dark:text-rose-200 dark:border-rose-700/50"
                : card.severity === "financial"
                ? "bg-amber-100/90 text-amber-800 border-amber-300/70 dark:bg-amber-900/40 dark:text-amber-200 dark:border-amber-700/50"
                : "bg-sky-100/90 text-sky-800 border-sky-300/70 dark:bg-sky-900/40 dark:text-sky-200 dark:border-sky-700/50";

            return (
              <motion.div
                key={card.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn("rounded-3xl border p-4 space-y-3 shadow-sm", tone)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-semibold",
                      badgeTone
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {card.badge}
                  </span>
                  <ShieldAlert className="h-4 w-4 text-zinc-400" />
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-bold text-zinc-900 dark:text-zinc-100">
                    {card.title}
                  </h3>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400">
                    触发条件：{card.trigger}
                  </p>
                </div>

                <ol className="space-y-1.5 text-sm text-zinc-700 dark:text-zinc-200 list-decimal list-inside">
                  {card.protocol.map((step, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {step}
                    </li>
                  ))}
                </ol>

                <div className="rounded-xl border border-zinc-200/70 dark:border-zinc-700/60 bg-zinc-50/80 dark:bg-zinc-900/60 px-3 py-2 text-xs font-medium text-rose-800 dark:text-rose-200">
                  红线铁律：{card.redLine}
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4 pb-6">
          <div className="rounded-3xl border border-zinc-200/80 dark:border-zinc-700/60 bg-stone-50/90 dark:bg-zinc-800/75 p-4 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
              <KeyRound className="h-4 w-4 text-amber-700 dark:text-amber-300" />
              <span>LLM 模型引擎无缝切换（MCP 协议层）</span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {PROVIDERS.map((p) => (
                <motion.button
                  key={p.id}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setDraft({ ...draft, activeProvider: p.id })}
                  className={cn(
                    "rounded-2xl border p-3 text-left transition-colors cursor-pointer",
                    draft.activeProvider === p.id
                      ? "border-zinc-800 bg-zinc-800 text-zinc-50 dark:border-zinc-200 dark:bg-zinc-200 dark:text-zinc-900"
                      : "border-zinc-200/70 dark:border-zinc-700/60 bg-stone-100/70 dark:bg-zinc-900/60 text-zinc-700 dark:text-zinc-200"
                  )}
                >
                  <div className="text-sm font-semibold">{p.label}</div>
                  <div
                    className={cn(
                      "text-xs mt-0.5",
                      draft.activeProvider === p.id
                        ? "text-zinc-300 dark:text-zinc-600"
                        : "text-zinc-500 dark:text-zinc-400"
                    )}
                  >
                    {p.desc}
                  </div>
                </motion.button>
              ))}
            </div>

            <div className="rounded-2xl border border-emerald-300/60 dark:border-emerald-800/50 bg-emerald-50/75 dark:bg-emerald-900/20 p-3 space-y-1.5 text-xs text-emerald-900 dark:text-emerald-200">
              <div className="font-semibold">
                密钥安全隔离：所有 API Key 严格托管于服务端 `.env`（前端零暴露）
              </div>
              <div className="flex flex-wrap gap-2 text-[11px]">
                <span>DeepSeek：{envConfigured.deepseek ? "已就绪" : "未配置"}</span>
                <span>·</span>
                <span>Claude：{envConfigured.claude ? "已就绪" : "未配置"}</span>
                <span>·</span>
                <span>Gemini：{envConfigured.gemini ? "已就绪" : "未配置"}</span>
              </div>
            </div>

            {draft.activeProvider === "deepseek" && (
              <div className="space-y-2.5 pt-1">
                <FieldInput
                  label="DeepSeek Endpoint"
                  value={draft.deepseekEndpoint}
                  onChange={(v) => setDraft({ ...draft, deepseekEndpoint: v })}
                />
                <FieldInput
                  label="Model"
                  value={draft.deepseekModel}
                  onChange={(v) => setDraft({ ...draft, deepseekModel: v })}
                />
              </div>
            )}

            {draft.activeProvider === "claude" && (
              <div className="space-y-2.5 pt-1">
                <FieldInput
                  label="Claude Endpoint"
                  value={draft.claudeEndpoint}
                  onChange={(v) => setDraft({ ...draft, claudeEndpoint: v })}
                />
                <FieldInput
                  label="Model"
                  value={draft.claudeModel}
                  onChange={(v) => setDraft({ ...draft, claudeModel: v })}
                />
              </div>
            )}

            {draft.activeProvider === "gemini" && (
              <div className="space-y-2.5 pt-1">
                <FieldInput
                  label="Gemini Endpoint"
                  value={draft.geminiEndpoint}
                  onChange={(v) => setDraft({ ...draft, geminiEndpoint: v })}
                />
                <FieldInput
                  label="Model"
                  value={draft.geminiModel}
                  onChange={(v) => setDraft({ ...draft, geminiModel: v })}
                />
              </div>
            )}

            {draft.activeProvider === "local-auditor" && (
              <div className="rounded-2xl border border-emerald-300/60 dark:border-emerald-800/50 bg-emerald-50/75 dark:bg-emerald-950/25 p-3 text-xs text-emerald-900 dark:text-emerald-200 leading-relaxed">
                当前已选「本地书库引擎」：无需外部 API Key，系统直接检索 SQLite FTS5 双索引，严格执行 T0-T9 规则校验与状态机审计。
              </div>
            )}

            <FieldInput
              label="MCP Server Endpoint"
              value={draft.mcpEndpoint}
              onChange={(v) => setDraft({ ...draft, mcpEndpoint: v })}
            />
          </div>

        <div className="rounded-2xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-100/90 dark:bg-zinc-700/60 p-4 space-y-2.5 shadow-sm">
          <p className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
            {bookStats
              ? `${bookStats.totalCorpusBooks} 本书里，${bookStats.activeExtractedBooks} 本已经提炼出规则，${bookStats.unextractedBooks} 本还没提炼。`
              : "正在读取书库统计…"}
          </p>
          {bookStats?.missingBooks && bookStats.missingBooks.length > 0 && (
            <p className="text-xs text-zinc-500 dark:text-zinc-300">
              {bookStats.missingBooks.map((b) => `《${b}》`).join("、")}
              尚未收录（规则标记为「有出处但书未获取」，不作实证引文）。
            </p>
          )}
        </div>

        <div className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-50/90 dark:bg-zinc-700/60 p-4 space-y-3 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                <Database className="h-4 w-4 text-sky-700 dark:text-sky-300" />
                <span>只读本地书库与 FTS5 双索引</span>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-300">
                已提炼 19 本 · 本地切片 {bookStats ? `${bookStats.bookCount} 文件 / ${bookStats.chunkCount} 段` : "未读取"}
              </span>
            </div>

            <FieldInput
              label="本地 .txt 书库路径（只读，不向前端暴露原文）"
              value={draft.bookDirectory}
              onChange={(v) => setDraft({ ...draft, bookDirectory: v })}
            />

            {bookStats?.csvPath && (
              <div className="text-xs text-zinc-500 dark:text-zinc-400">
                索引清单文件：{bookStats.csvPath}
              </div>
            )}

            {bookStats && bookStats.books.length > 0 && (
              <div className="space-y-1.5 rounded-2xl border border-zinc-200/60 dark:border-zinc-700/50 bg-stone-100/70 dark:bg-zinc-900/60 p-3">
                <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  已索引书目元信息：
                </div>
                {bookStats.books.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-xs text-zinc-700 dark:text-zinc-200"
                  >
                    <span className="inline-flex items-center gap-1.5 truncate">
                      <BookOpen className="h-3.5 w-3.5 text-sky-700 dark:text-sky-300 shrink-0" />
                      {b.title}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
                      {b.chunkCount} 段
                    </span>
                  </div>
                ))}
              </div>
            )}

            {isMaster ? (
              <div className="flex items-center gap-2">
                <TactileButton
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={isReindexing}
                  onClick={() => onReindexBooks(draft.bookDirectory)}
                >
                  <RefreshCw
                    className={cn("h-3.5 w-3.5", isReindexing && "animate-spin")}
                  />
                  {isReindexing ? "重建中..." : "重建 FTS5 索引"}
                </TactileButton>

                <TactileButton
                  variant="primary"
                  size="sm"
                  className="flex-1"
                  disabled={isSaving}
                  onClick={handleSave}
                >
                  {savedNotice ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      已保存
                    </>
                  ) : isSaving ? (
                    "保存中..."
                  ) : (
                    "保存配置"
                  )}
                </TactileButton>
              </div>
            ) : (
              <div className="rounded-2xl border border-amber-300/70 dark:border-amber-800/60 bg-amber-50/80 dark:bg-amber-950/25 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
                当前为物理隔离的独立访客账本，系统配置与书库索引由管理员统一托管
              </div>
            )}
          </div>

          {/* Real-Time Book Parsing & Viewpoint Extraction via MCP */}
          <div className="rounded-3xl border border-zinc-200/80 dark:border-zinc-600/50 bg-stone-50/90 dark:bg-zinc-700/60 p-4 space-y-3 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100">
              <Sparkles className="h-4 w-4 text-violet-700 dark:text-violet-300" />
              <span>书籍解析与观点提取（MCP 实时建库）</span>
            </div>
            <p className="text-xs text-zinc-600 dark:text-zinc-300 leading-relaxed">
              上传自备 `.txt` 原书，系统将自动完成 FTS5 双索引分块、MCP 识别真实书名，并提炼可入库的逐字决策规则。
            </p>

            {isMaster ? (
              <label className="flex items-center justify-center gap-2 rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-500 bg-stone-100/80 dark:bg-zinc-800/60 py-3 px-4 text-sm font-medium text-zinc-700 dark:text-zinc-200 hover:bg-stone-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer">
                <FileUp className="h-4 w-4 shrink-0" />
                <span>{isIngesting ? "正在分块并识别书名..." : "选择 .txt 书籍上传解析"}</span>
                <input
                  type="file"
                  accept=".txt"
                  disabled={isIngesting}
                  onChange={handleBookUpload}
                  className="hidden"
                />
              </label>
            ) : (
              <div className="rounded-2xl border border-zinc-200/70 dark:border-zinc-600/50 bg-stone-100/80 dark:bg-zinc-800/60 px-3.5 py-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                当前为物理隔离的独立访客账本，系统配置与书库索引由管理员统一托管
              </div>
            )}

            {parseStatusMsg && (
              <div className="rounded-xl border border-sky-200/80 dark:border-sky-700/50 bg-sky-50/80 dark:bg-sky-900/25 px-3 py-2 text-xs text-sky-900 dark:text-sky-200">
                {parseStatusMsg}
              </div>
            )}

            {ingestedBook && (
              <TactileButton
                variant="primary"
                size="sm"
                className="w-full"
                disabled={isExtracting}
                onClick={handleExtractViewpoints}
              >
                <Sparkles className="h-3.5 w-3.5" />
                {isExtracting
                  ? "正在通过 MCP 提炼规则..."
                  : `从《${ingestedBook.title}》提炼决策规则 / 金句`}
              </TactileButton>
            )}

            {candidates.length > 0 && (
              <div className="space-y-2.5 pt-1">
                <div className="flex items-center justify-between text-xs text-zinc-500 dark:text-zinc-300">
                  <span>
                    提取模式：{extractMode === "mcp-llm" ? "MCP LLM 提炼" : "本地原句提取"}
                  </span>
                  <span>共 {candidates.length} 条候选</span>
                </div>

                {candidates.map((cand, idx) => (
                  <label
                    key={idx}
                    className="flex items-start gap-2.5 rounded-2xl border border-zinc-200/70 dark:border-zinc-600/50 bg-stone-100/75 dark:bg-zinc-800/70 p-3 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(selectedIdx[idx])}
                      onChange={(e) =>
                        setSelectedIdx((prev) => ({
                          ...prev,
                          [idx]: e.target.checked,
                        }))
                      }
                      className="mt-1 accent-zinc-800 dark:accent-zinc-200"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="text-sm font-semibold text-zinc-800 dark:text-zinc-100">
                        {cand.oneLine}
                      </div>
                      <div className="text-xs text-zinc-500 dark:text-zinc-400">
                        《{cand.book}》· {cand.chapter} · 适用 {cand.appliesTo}
                      </div>
                      <blockquote className="border-l-2 border-sky-500/50 pl-2 text-xs italic text-zinc-600 dark:text-zinc-300">
                        “{cand.quote}”
                      </blockquote>
                    </div>
                  </label>
                ))}

                <TactileButton
                  variant="primary"
                  size="sm"
                  className="w-full"
                  disabled={isSavingExtracted}
                  onClick={handleSaveExtractedRules}
                >
                  <Check className="h-3.5 w-3.5" />
                  {isSavingExtracted ? "正在入库..." : "确认保存选中规则至规则库"}
                </TactileButton>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function FieldInput({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  disabled = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-zinc-600 dark:text-zinc-300">
        {label}
      </span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-full rounded-xl border border-zinc-300/70 dark:border-zinc-700/70 bg-zinc-50 dark:bg-zinc-900 px-3 py-2 text-sm text-zinc-800 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none",
          disabled && "opacity-60 cursor-not-allowed"
        )}
      />
    </label>
  );
}
