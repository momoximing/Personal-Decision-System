"use client";

import React, { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type {
  AppSettings,
  AuditState,
  BlindSpotProfile,
  BookIndexStats,
  ChatMessage,
  ChatSession,
  ConclusionCard,
  DecisionCase,
  DecisionRule,
  QualityRating,
  RuleStatus,
  TabId,
} from "@/lib/types";
import { MobileShell } from "@/components/layout/MobileShell";
import { ChatTab } from "@/components/tabs/ChatTab";
import { RulesTab } from "@/components/tabs/RulesTab";
import { LedgerTab } from "@/components/tabs/LedgerTab";
import { SettingsTab } from "@/components/tabs/SettingsTab";

const DEFAULT_SETTINGS: AppSettings = {
  activeProvider: "local-auditor",
  deepseekApiKey: "",
  deepseekEndpoint: "https://api.deepseek.com/v1/chat/completions",
  deepseekModel: "deepseek-chat",
  claudeApiKey: "",
  claudeEndpoint: "https://api.anthropic.com/v1/messages",
  claudeModel: "claude-sonnet-4-5",
  geminiApiKey: "",
  geminiEndpoint: "https://generativelanguage.googleapis.com/v1beta/models",
  geminiModel: "gemini-2.5-flash",
  mcpEndpoint: "/api/mcp",
  bookDirectory: "./data/books",
};

function createSessionId(): string {
  return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export default function HomePage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabId>("chat");
  const [accountLabel, setAccountLabel] = useState<string>("");
  const [isMaster, setIsMaster] = useState<boolean>(true);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [envConfigured, setEnvConfigured] = useState<{
    deepseek: boolean;
    claude: boolean;
    gemini: boolean;
  }>({ deepseek: false, claude: false, gemini: false });

  // Tab 1: Chat Workbench + Separate Raw Chat Sessions
  const [activeSessionId, setActiveSessionId] = useState<string>(createSessionId);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [auditState, setAuditState] = useState<AuditState>("INTAKE");
  const [currentCard, setCurrentCard] = useState<ConclusionCard | null>(null);
  const [injectedCase, setInjectedCase] = useState<DecisionCase | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isFinalized, setIsFinalized] = useState(false);
  const [isSavingCase, setIsSavingCase] = useState(false);

  // Tab 2: Rules + Hermes memory state
  const [rules, setRules] = useState<DecisionRule[]>([]);
  const [blindSpots, setBlindSpots] = useState<BlindSpotProfile[]>([]);
  const [isLoadingRules, setIsLoadingRules] = useState(true);
  const [isRunningHermes, setIsRunningHermes] = useState(false);

  // Tab 3: Ledger state
  const [cases, setCases] = useState<DecisionCase[]>([]);
  const [isLoadingCases, setIsLoadingCases] = useState(true);
  const [reviewingId, setReviewingId] = useState<string | null>(null);

  // Tab 4: Settings & Book index state
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [bookStats, setBookStats] = useState<BookIndexStats | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [isReindexing, setIsReindexing] = useState(false);

  const loadRules = useCallback(async () => {
    setIsLoadingRules(true);
    try {
      const res = await fetch("/api/rules");
      if (res.ok) {
        const data = await res.json();
        setRules(data.rules ?? []);
        setBlindSpots(data.blindSpots ?? []);
      }
    } finally {
      setIsLoadingRules(false);
    }
  }, []);

  const loadCases = useCallback(async () => {
    setIsLoadingCases(true);
    try {
      const res = await fetch("/api/cases");
      if (res.ok) {
        const data = await res.json();
        setCases(data.cases ?? []);
      }
    } finally {
      setIsLoadingCases(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    try {
      const res = await fetch("/api/sessions");
      if (res.ok) {
        const data = await res.json();
        setSessions(data.sessions ?? []);
      }
    } catch {
      // ignore offline
    }
  }, []);

  const loadSettingsAndBooks = useCallback(async () => {
    try {
      const [authRes, settingsRes, booksRes] = await Promise.all([
        fetch("/api/auth"),
        fetch("/api/settings"),
        fetch("/api/books"),
      ]);
      if (authRes.ok) {
        const aData = await authRes.json();
        if (aData.accountLabel) setAccountLabel(aData.accountLabel);
        if (typeof aData.isMaster === "boolean") setIsMaster(aData.isMaster);
      }
      if (settingsRes.ok) {
        const sData = await settingsRes.json();
        if (sData.settings) setSettings(sData.settings);
        if (sData.envConfigured) setEnvConfigured(sData.envConfigured);
      }
      if (booksRes.ok) {
        const bData = await booksRes.json();
        setBookStats(bData);
      }
    } catch {
      // Offline fallback
    }
  }, []);

  const handleLogout = async () => {
    if (isLoggingOut) return;
    setIsLoggingOut(true);
    try {
      const res = await fetch("/api/auth", { method: "DELETE" });
      if (!res.ok) {
        setIsLoggingOut(false);
        return;
      }
      router.replace("/login");
      router.refresh();
    } catch {
      setIsLoggingOut(false);
    }
  };

  useEffect(() => {
    void loadRules();
    void loadCases();
    void loadSessions();
    void loadSettingsAndBooks();
  }, [loadRules, loadCases, loadSessions, loadSettingsAndBooks]);

  const persistRawSession = useCallback(
    async (
      sid: string,
      nextMessages: ChatMessage[],
      nextState: AuditState,
      nextCard: ConclusionCard | null
    ) => {
      if (nextMessages.length === 0) return;
      const firstUser = nextMessages.find((m) => m.role === "user")?.content;
      const now = new Date().toISOString();
      const payload: ChatSession = {
        id: sid,
        title: (firstUser || injectedCase?.title || "原始审计对话").slice(0, 26),
        auditState: nextState,
        messages: nextMessages,
        currentCard: nextCard,
        createdAt: now,
        updatedAt: now,
      };
      await fetch("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      }).catch(() => {});
      void loadSessions();
    },
    [injectedCase?.title, loadSessions]
  );

  const handleSendMessage = async (text: string) => {
    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: text,
      state: auditState,
      createdAt: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setIsSending(true);
    setIsFinalized(false);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextHistory,
          currentState: auditState,
          currentCard,
          injectedCase,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "审计请求失败");
      }

      const assistantMsg: ChatMessage = {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: data.reply,
        state: data.nextState,
        createdAt: new Date().toISOString(),
        card: data.card ?? undefined,
        updatedFields: data.updatedFields ?? undefined,
        citationsUsed: data.citationsUsed ?? undefined,
      };

      const finalMessages = [...nextHistory, assistantMsg];
      const nextCard = data.card ?? currentCard;
      setMessages(finalMessages);
      setAuditState(data.nextState);
      if (data.card) {
        setCurrentCard(data.card);
      }
      if (data.refusedCaseId) {
        void loadCases();
      }
      void persistRawSession(
        activeSessionId,
        finalMessages,
        data.nextState,
        nextCard
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络或模型调用异常";
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: "assistant",
          content: `审计中断：${msg}。可在「安全」页切换至本地书库引擎或检查 API Key。`,
          state: auditState,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsSending(false);
    }
  };

  const handleResetSession = () => {
    setActiveSessionId(createSessionId());
    setMessages([]);
    setAuditState("INTAKE");
    setCurrentCard(null);
    setInjectedCase(null);
    setIsFinalized(false);
  };

  const handleSelectSession = (session: ChatSession) => {
    setActiveSessionId(session.id);
    setMessages(session.messages);
    setAuditState(session.auditState);
    setCurrentCard(session.currentCard);
    setInjectedCase(null);
    setIsFinalized(false);
  };

  const handleCardChange = (updated: ConclusionCard) => {
    setCurrentCard(updated);
    setIsFinalized(false);
    void persistRawSession(activeSessionId, messages, auditState, updated);
  };

  const handleFinalizeCase = async () => {
    if (!currentCard || isSavingCase) return;
    setIsSavingCase(true);
    try {
      const title = currentCard.conclusion.slice(0, 28);
      const res = await fetch("/api/cases", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: injectedCase?.id,
          title,
          summary: currentCard.conclusion,
          card: currentCard,
          transcript: messages,
        }),
      });
      if (res.ok) {
        setIsFinalized(true);
        await loadCases();
      }
    } finally {
      setIsSavingCase(false);
    }
  };

  const handleInjectCase = async (decisionCase: DecisionCase) => {
    const newSid = createSessionId();
    setActiveSessionId(newSid);
    setInjectedCase(decisionCase);
    setCurrentCard(decisionCase.card);
    setAuditState("REFINEMENT");
    setIsFinalized(false);
    setActiveTab("chat");

    setIsSending(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: [],
          currentState: "REFINEMENT",
          currentCard: decisionCase.card,
          injectedCase: decisionCase,
          isInjectionAck: true,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        const ackMsg: ChatMessage = {
          id: `inj-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          state: data.nextState ?? "REFINEMENT",
          createdAt: new Date().toISOString(),
          card: decisionCase.card,
          citationsUsed: data.citationsUsed ?? undefined,
          injectedCaseId: decisionCase.id,
        };
        setMessages([ackMsg]);
        void persistRawSession(
          newSid,
          [ackMsg],
          data.nextState ?? "REFINEMENT",
          decisionCase.card
        );
      }
    } finally {
      setIsSending(false);
    }
  };

  const handleReviewCase = async (caseId: string) => {
    setReviewingId(caseId);
    try {
      const res = await fetch("/api/hermes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ caseId }),
      });
      if (res.ok) {
        await Promise.all([loadCases(), loadRules()]);
      }
    } finally {
      setReviewingId(null);
    }
  };

  const handleUpdateCaseQuality = async (
    caseId: string,
    patch: { processQuality?: QualityRating; outcomeQuality?: QualityRating }
  ) => {
    setCases((prev) =>
      prev.map((c) => (c.id === caseId ? { ...c, ...patch } : c))
    );
    await fetch("/api/cases", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: caseId, ...patch }),
    });
  };

  const handleUpdateRuleStatus = async (
    ruleId: string,
    ruleStatus: RuleStatus
  ) => {
    setRules((prev) =>
      prev.map((r) => (r.id === ruleId ? { ...r, ruleStatus } : r))
    );
    await fetch("/api/rules", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: ruleId, ruleStatus }),
    });
  };

  const handleTriggerHermes = async () => {
    setIsRunningHermes(true);
    try {
      const res = await fetch("/api/hermes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runAllPending: true }),
      });
      if (res.ok) {
        await Promise.all([loadRules(), loadCases()]);
      }
    } finally {
      setIsRunningHermes(false);
    }
  };

  const handleSaveSettings = async (next: AppSettings) => {
    setIsSavingSettings(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
      }
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleReindexBooks = async (directory: string) => {
    setIsReindexing(true);
    try {
      const res = await fetch("/api/books", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ directory }),
      });
      if (res.ok) {
        const data = await res.json();
        setBookStats(data);
      }
    } finally {
      setIsReindexing(false);
    }
  };

  const pendingReviews = cases.filter(
    (c) => c.status !== "reviewed" && c.status !== "refused"
  ).length;

  return (
    <MobileShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      auditState={auditState}
      provider={settings.activeProvider}
      accountLabel={accountLabel}
      onLogout={handleLogout}
      isLoggingOut={isLoggingOut}
      badges={{
        rules: rules.length,
        ledger: pendingReviews,
      }}
    >
      {activeTab === "chat" && (
        <ChatTab
          messages={messages}
          sessions={sessions}
          activeSessionId={activeSessionId}
          auditState={auditState}
          currentCard={currentCard}
          injectedCaseTitle={injectedCase?.title ?? null}
          isSending={isSending}
          isFinalized={isFinalized}
          isSavingCase={isSavingCase}
          onSendMessage={handleSendMessage}
          onResetSession={handleResetSession}
          onSelectSession={handleSelectSession}
          onClearInjectedCase={() => setInjectedCase(null)}
          onCardChange={handleCardChange}
          onFinalizeCase={handleFinalizeCase}
        />
      )}

      {activeTab === "rules" && (
        <RulesTab
          rules={rules}
          blindSpots={blindSpots}
          isLoading={isLoadingRules}
          isRunningHermes={isRunningHermes}
          onTriggerHermes={handleTriggerHermes}
          onUpdateRuleStatus={handleUpdateRuleStatus}
          isMaster={isMaster}
        />
      )}

      {activeTab === "ledger" && (
        <LedgerTab
          cases={cases}
          isLoading={isLoadingCases}
          onInjectCase={handleInjectCase}
          onReviewCase={handleReviewCase}
          onUpdateQuality={handleUpdateCaseQuality}
          reviewingId={reviewingId}
        />
      )}

      {activeTab === "settings" && (
        <SettingsTab
          settings={settings}
          envConfigured={envConfigured}
          bookStats={bookStats}
          isMaster={isMaster}
          isSaving={isSavingSettings}
          isReindexing={isReindexing}
          onSaveSettings={handleSaveSettings}
          onReindexBooks={handleReindexBooks}
          onRulesUpdated={loadRules}
          onBooksUpdated={loadSettingsAndBooks}
        />
      )}
    </MobileShell>
  );
}
