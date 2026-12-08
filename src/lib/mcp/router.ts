import type { AppSettings } from "@/lib/types";
import { getAppSettings } from "@/lib/db/sqlite";

export interface McpChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface McpToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: McpToolSpec[] = [
  {
    name: "search_canonical_rules",
    description:
      "Search the canonical SQLite rules table (R-001..R-069) for authoritative verbatim Evidence citations (book, chapter, quote).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "number" },
      },
      required: ["query"],
    },
  },
  {
    name: "search_books",
    description:
      "Search local .txt files via SQLite FTS5 for background user context ONLY (never use as authoritative Evidence citations).",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        limit: { type: "number" },
      },
      required: ["query"],
    },
  },
  {
    name: "list_decision_rules",
    description:
      "Retrieve System Rules, Hermes-extracted dynamic rules, and the user's cognitive blind-spot profile.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "list_ledger_cases",
    description:
      "Retrieve finalized Conclusion Cards stored in the personal decision ledger.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "extract_book_viewpoints",
    description:
      "Use the configured MCP LLM to extract candidate decision rules (one-line rule, verbatim quote, chapter) from an ingested bookId.",
    inputSchema: {
      type: "object",
      properties: {
        bookId: { type: "string" },
        maxRules: { type: "number" },
      },
      required: ["bookId"],
    },
  },
  {
    name: "run_hermes_reflection",
    description:
      "Execute Hermes reflexive learning on finalized cases to extract new dynamic rules and blind spots.",
    inputSchema: {
      type: "object",
      properties: {
        caseId: { type: "string" },
      },
    },
  },
];

/**
 * LLM-agnostic MCP completion caller.
 * Supports DeepSeek, Claude, Gemini, or returns null when local-auditor mode is active / key is missing.
 */
export async function callConfiguredLlm(
  messages: McpChatMessage[],
  options?: { jsonMode?: boolean; overrideSettings?: AppSettings }
): Promise<string | null> {
  const settings = options?.overrideSettings ?? getAppSettings();

  if (settings.activeProvider === "local-auditor") {
    return null;
  }

  if (settings.activeProvider === "deepseek") {
    const apiKey = (
      process.env.DEEPSEEK_API_KEY ||
      settings.deepseekApiKey ||
      ""
    ).trim();
    if (!apiKey) return null;

    // 2026-12-08 事故：本端点（deepseek-flash）在本系统的长 system prompt 之后直接续写，
    // 会退化成「几百个 token 的纯空白」（finish_reason=stop，content 全是空格）——
    // 上游 JSON.parse 失败 → 静默退回确定性模板，表现为「第 2 轮起模型不介入」。
    // 已实测：temperature（0 / 0.15 / 0.35）无关；根因是 prompt 末尾是带缩进的 JSON schema，
    // 模型沿缩进"续写空格"。在消息末尾补一条短输出契约即可稳定得到合法 JSON。
    // 另保留一次重试（换 temperature、最后一次去掉 response_format）作为兜底。
    const jsonContract: McpChatMessage = {
      role: "system",
      content:
        "\u8f93\u51fa\u5951\u7ea6\uff1a\u4e25\u683c\u53ea\u8f93\u51fa\u4e00\u4e2a JSON \u5bf9\u8c61\u3002\u4e0d\u8981\u8f93\u51fa\u7a7a\u884c\u3001\u4e0d\u8981\u7528\u7f29\u8fdb\u5bf9\u9f50\u3001\u4e0d\u8981 markdown \u4ee3\u7801\u5757\u3001\u4e0d\u8981\u4efb\u4f55\u524d\u540e\u8bf4\u660e\u3002",
    };

    const attempts = options?.jsonMode
      ? [
          { jsonMode: true, messages: [...messages, jsonContract], temperature: 0.35 },
          { jsonMode: true, messages: [...messages, jsonContract], temperature: 0.1 },
          { jsonMode: false, messages: [...messages, jsonContract], temperature: 0.2 },
        ]
      : [{ jsonMode: false, messages, temperature: 0.35 }];

    let lastError: Error | null = null;
    for (let i = 0; i < attempts.length; i++) {
      const attempt = attempts[i];
      const response = await fetch(settings.deepseekEndpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: settings.deepseekModel || "deepseek-chat",
          messages: attempt.messages,
          temperature: attempt.temperature,
          ...(attempt.jsonMode
            ? { response_format: { type: "json_object" } }
            : {}),
        }),
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(
          `DeepSeek API \u9519\u8bef (${response.status}): ${errText.slice(0, 120)}`
        );
      }
      const rawBody = await response.text();
      const json = JSON.parse(rawBody) as {
        choices?: Array<{
          message?: { content?: string; reasoning_content?: string };
          finish_reason?: string;
        }>;
      };
      const content = json.choices?.[0]?.message?.content ?? "";
      if (content.trim()) return content;
      lastError = new Error(
        `DeepSeek \u8f93\u51fa\u4e3a\u7a7a\u767d\uff08finish_reason=${json.choices?.[0]?.finish_reason}\uff0c\u7b2c ${i + 1} \u6b21\uff09`
      );
      console.error("[router] empty content, retrying:", lastError.message);
    }
    throw lastError ?? new Error("DeepSeek \u672a\u8fd4\u56de\u5185\u5bb9");
  }

  if (settings.activeProvider === "claude") {
    const apiKey = (
      process.env.ANTHROPIC_API_KEY ||
      settings.claudeApiKey ||
      ""
    ).trim();
    if (!apiKey) return null;
    const systemPrompt = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const nonSystem = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "assistant" : "user",
        content: m.content,
      }));

    const response = await fetch(settings.claudeEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: settings.claudeModel || "claude-sonnet-4-5",
        max_tokens: 2048,
        system: systemPrompt,
        messages: nonSystem,
        temperature: 0.35,
      }),
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Claude API 错误 (${response.status}): ${errText.slice(0, 120)}`);
    }
    const json = (await response.json()) as {
      content?: Array<{ type?: string; text?: string }>;
    };
    return (
      json.content
        ?.filter((b) => b.type === "text" && b.text)
        .map((b) => b.text)
        .join("\n") ?? null
    );
  }

  if (settings.activeProvider === "gemini") {
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      settings.geminiApiKey ||
      ""
    ).trim();
    if (!apiKey) return null;
    const model = settings.geminiModel || "gemini-2.5-flash";
    const base = settings.geminiEndpoint.replace(/\/$/, "");
    const url = `${base}/${model}:generateContent?key=${encodeURIComponent(
      apiKey
    )}`;

    const systemInstruction = messages
      .filter((m) => m.role === "system")
      .map((m) => m.content)
      .join("\n\n");
    const contents = messages
      .filter((m) => m.role !== "system")
      .map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      }));

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: systemInstruction
          ? { parts: [{ text: systemInstruction }] }
          : undefined,
        contents,
        generationConfig: {
          temperature: 0.35,
          ...(options?.jsonMode ? { responseMimeType: "application/json" } : {}),
        },
      }),
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Gemini API 错误 (${response.status}): ${errText.slice(0, 120)}`);
    }
    const json = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    return json.candidates?.[0]?.content?.parts?.[0]?.text ?? null;
  }

  return null;
}
