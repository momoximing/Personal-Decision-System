import { NextResponse } from "next/server";
import { runAuditTurn } from "@/lib/auditor/state-machine";
import { withTenantDb } from "@/lib/db/with-tenant";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const result = await withTenantDb(
      () =>
        runAuditTurn({
          messages: Array.isArray(body.messages) ? body.messages : [],
          currentState: body.currentState ?? "INTAKE",
          currentCard: body.currentCard ?? null,
          injectedCase: body.injectedCase ?? null,
          isInjectionAck: Boolean(body.isInjectionAck),
        }),
      { ensureBooks: true }
    );
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Chat audit execution failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
