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
    if (!settings.deepseekApiKey.trim()) return null;
    const response = await fetch(settings.deepseekEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.deepseekApiKey.trim()}`,
      },
      body: JSON.stringify({
        model: settings.deepseekModel || "deepseek-chat",
        messages,
        temperature: 0.35,
        ...(options?.jsonMode
          ? { response_format: { type: "json_object" } }
          : {}),
      }),
    });
    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`DeepSeek API 错误 (${response.status}): ${errText.slice(0, 120)}`);
    }
    const json = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return json.choices?.[0]?.message?.content ?? null;
  }

  if (settings.activeProvider === "claude") {
    if (!settings.claudeApiKey.trim()) return null;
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
        "x-api-key": settings.claudeApiKey.trim(),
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
    if (!settings.geminiApiKey.trim()) return null;
    const model = settings.geminiModel || "gemini-2.5-flash";
    const base = settings.geminiEndpoint.replace(/\/$/, "");
    const url = `${base}/${model}:generateContent?key=${encodeURIComponent(
      settings.geminiApiKey.trim()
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
