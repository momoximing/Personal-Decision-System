import { NextResponse } from "next/server";
import { listChatSessions, saveChatSession } from "@/lib/db/sqlite";
import { withTenantDb } from "@/lib/db/with-tenant";
import type { ChatSession } from "@/lib/types";

export async function GET() {
  try {
    const sessions = await withTenantDb(async () => listChatSessions());
    return NextResponse.json({ sessions });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to load chat sessions";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const session = (await req.json()) as ChatSession;
    if (!session.id || !Array.isArray(session.messages)) {
      return NextResponse.json({ error: "Invalid session payload" }, { status: 400 });
    }
    await withTenantDb(async () => saveChatSession(session));
    return NextResponse.json({ saved: true, id: session.id });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save chat session";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
