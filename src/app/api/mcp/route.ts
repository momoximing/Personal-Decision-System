import { NextResponse } from "next/server";
import { MCP_TOOLS } from "@/lib/mcp/router";
import { searchBookPassages } from "@/lib/db/book-indexer";
import { withTenantDb } from "@/lib/db/with-tenant";
import { extractViewpointsFromBook } from "@/lib/mcp/book-extractor";
import { searchAuthoritativeRuleCitations } from "@/lib/auditor/rule-retriever";
import { listBlindSpots, listCases, listRules } from "@/lib/db/sqlite";
import { runHermesReflexiveLearning } from "@/lib/hermes/learning";

/**
 * MCP-compatible JSON-RPC 2.0 endpoint exposing local book RAG, rules, ledger, and Hermes reflection.
 */
export async function GET() {
  return NextResponse.json({
    protocol: "model-context-protocol",
    version: "2024-11-05",
    serverInfo: {
      name: "personal-decision-system-mcp",
      version: "2.0.0",
    },
    tools: MCP_TOOLS,
  });
}

export async function POST(req: Request) {
  try {
    const rpc = await req.json();
    const id = rpc.id ?? null;

    if (rpc.method === "tools/list") {
      return NextResponse.json({
        jsonrpc: "2.0",
        id,
        result: { tools: MCP_TOOLS },
      });
    }

    if (rpc.method === "tools/call") {
      const name = rpc.params?.name;
      const args = rpc.params?.arguments ?? {};

      return await withTenantDb(
        async () => {
          if (name === "search_canonical_rules") {
            const q = String(args.query || "");
            const citations = searchAuthoritativeRuleCitations(
              q,
              q,
              Number(args.limit) || 4
            );
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(citations) }],
              },
            });
          }

          if (name === "search_books") {
            const passages = searchBookPassages(
              String(args.query || ""),
              Number(args.limit) || 4
            );
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify(
                      passages.map((p) => ({
                        book: p.book,
                        chapter: p.chapter,
                        quote: p.quote,
                      }))
                    ),
                  },
                ],
              },
            });
          }

          if (name === "list_decision_rules") {
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify({
                      rules: listRules(),
                      blindSpots: listBlindSpots(),
                    }),
                  },
                ],
              },
            });
          }

          if (name === "list_ledger_cases") {
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [
                  {
                    type: "text",
                    text: JSON.stringify({ cases: listCases() }),
                  },
                ],
              },
            });
          }

          if (name === "extract_book_viewpoints") {
            const res = await extractViewpointsFromBook({
              bookId: String(args.bookId || ""),
              maxRules: args.maxRules ? Number(args.maxRules) : 5,
            });
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(res) }],
              },
            });
          }

          if (name === "run_hermes_reflection") {
            const res = await runHermesReflexiveLearning({
              caseId: args.caseId ? String(args.caseId) : undefined,
              runAllPending: !args.caseId,
            });
            return NextResponse.json({
              jsonrpc: "2.0",
              id,
              result: {
                content: [{ type: "text", text: JSON.stringify(res) }],
              },
            });
          }

          return NextResponse.json(
            {
              jsonrpc: "2.0",
              id,
              error: { code: -32601, message: `Unknown tool: ${name}` },
            },
            { status: 404 }
          );
        },
        { ensureBooks: true }
      );
    }

    return NextResponse.json(
      {
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unsupported method: ${rpc.method}` },
      },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "MCP error";
    return NextResponse.json(
      { jsonrpc: "2.0", id: null, error: { code: -32603, message } },
      { status: 500 }
    );
  }
}
