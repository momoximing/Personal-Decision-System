import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { ConclusionCardSchema, type QualityRating } from "@/lib/types";
import { getDb, listCases } from "@/lib/db/sqlite";
import { withTenantDb } from "@/lib/db/with-tenant";
import { runHermesReflexiveLearning } from "@/lib/hermes/learning";

export async function GET() {
  try {
    const cases = await withTenantDb(async () => listCases());
    return NextResponse.json({ cases });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load cases";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const cardParsed = ConclusionCardSchema.safeParse(body.card);
    if (!cardParsed.success) {
      return NextResponse.json(
        {
          error: "ConclusionCard schema validation failed",
          issues: cardParsed.error.issues,
        },
        { status: 400 }
      );
    }

    const savedResult = await withTenantDb(async () => {
      const db = getDb();
      const now = new Date();
      const nowIso = now.toISOString();
      const reviewDueIso = new Date(
        now.getTime() + 7 * 86400_000
      ).toISOString();
      const id =
        typeof body.id === "string" && body.id.trim()
          ? body.id.trim()
          : `case-${crypto.randomBytes(5).toString("hex")}`;
      const title =
        typeof body.title === "string" && body.title.trim()
          ? body.title.trim()
          : cardParsed.data.conclusion.slice(0, 32);
      const summary =
        typeof body.summary === "string" && body.summary.trim()
          ? body.summary.trim()
          : cardParsed.data.conclusion;
      const status = cardParsed.data.refusal?.triggered ? "refused" : "finalized";

      db.prepare(`
        INSERT INTO cases (id, title, summary, status, card_json, transcript_json, process_quality, outcome_quality, created_at, updated_at, review_due_at, reviewed_at)
        VALUES (?, ?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, NULL)
        ON CONFLICT(id) DO UPDATE SET
          title = excluded.title,
          summary = excluded.summary,
          status = excluded.status,
          card_json = excluded.card_json,
          transcript_json = excluded.transcript_json,
          updated_at = excluded.updated_at
      `).run(
        id,
        title,
        summary,
        status,
        JSON.stringify(cardParsed.data),
        JSON.stringify(Array.isArray(body.transcript) ? body.transcript : []),
        nowIso,
        nowIso,
        reviewDueIso
      );

      void runHermesReflexiveLearning().catch(() => {});

      return { id, saved: true, reviewDueAt: reviewDueIso };
    });

    return NextResponse.json(savedResult);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save case";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * T9 Independent Review Toggles: Process Quality and Outcome Quality are tracked independently.
 */
export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      processQuality?: QualityRating;
      outcomeQuality?: QualityRating;
    };

    if (!body.id) {
      return NextResponse.json({ error: "Missing case id" }, { status: 400 });
    }

    const patchRes = await withTenantDb(async () => {
      const db = getDb();
      const existing = db
        .prepare("SELECT process_quality, outcome_quality FROM cases WHERE id = ?")
        .get(body.id!) as
        | { process_quality: QualityRating; outcome_quality: QualityRating }
        | undefined;

      if (!existing) {
        return null;
      }

      const nextProcess =
        body.processQuality !== undefined
          ? body.processQuality
          : existing.process_quality;
      const nextOutcome =
        body.outcomeQuality !== undefined
          ? body.outcomeQuality
          : existing.outcome_quality;
      const nowIso = new Date().toISOString();

      db.prepare(
        "UPDATE cases SET process_quality = ?, outcome_quality = ?, updated_at = ? WHERE id = ?"
      ).run(nextProcess, nextOutcome, nowIso, body.id!);

      return {
        id: body.id,
        processQuality: nextProcess,
        outcomeQuality: nextOutcome,
      };
    });

    if (!patchRes) {
      return NextResponse.json({ error: "Case not found" }, { status: 404 });
    }

    return NextResponse.json(patchRes);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update case";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
