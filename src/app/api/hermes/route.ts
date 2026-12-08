import { NextResponse } from "next/server";
import { withTenantDb } from "@/lib/db/with-tenant";
import { runHermesReflexiveLearning } from "@/lib/hermes/learning";

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const result = await withTenantDb(() =>
      runHermesReflexiveLearning({
        caseId: typeof body.caseId === "string" ? body.caseId : undefined,
        runAllPending: Boolean(body.runAllPending),
      })
    );
    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Hermes reflection failed";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
