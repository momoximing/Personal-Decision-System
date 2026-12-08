import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getDb, listBlindSpots, listRules } from "@/lib/db/sqlite";
import { withTenantDb } from "@/lib/db/with-tenant";
import { TRIGGER_BOOK_UNLOCK_CONDITIONS } from "@/lib/rule-taxonomy";
import type { RuleStatus } from "@/lib/types";

const VALID_STATUSES: RuleStatus[] = [
  "待验证",
  "推的",
  "试运行",
  "原著已溯源",
  "已验证有效",
  "已证伪待修",
];

export async function GET() {
  try {
    const data = await withTenantDb(async () => ({
      rules: listRules(),
      blindSpots: listBlindSpots(),
    }));
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load rules";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      rules?: Array<{
        oneLine: string;
        book: string;
        chapter: string;
        quote: string;
        appliesTo?: string;
        falsifiedWhen?: string;
      }>;
    };

    const items = Array.isArray(body.rules) ? body.rules : [];
    if (items.length === 0) {
      return NextResponse.json(
        { error: "没有可保存的规则条目" },
        { status: 400 }
      );
    }

    const result = await withTenantDb(async () => {
      const db = getDb();
      const existingCountRow = db
        .prepare("SELECT COUNT(*) as cnt FROM rules")
        .get() as { cnt: number };
      let seq = Math.max(70, existingCountRow.cnt + 1);

      const now = new Date().toISOString();
      const insertedCodes: string[] = [];

      const stmt = db.prepare(`
        INSERT INTO rules (
          id, code, layer, source_kind, title, one_line, body, source_type,
          rule_status, state, book_ref, chapter, verbatim_quote, applies_to,
          falsified_when, trigger_condition, trigger_only, unlock_condition,
          confidence, case_id, created_at
        )
        VALUES (?, ?, 4, '有逐字原话', ?, ?, ?, 'system', '推的', '候选', ?, ?, ?, ?, ?, ?, ?, ?, 0.8, NULL, ?)
      `);

      db.exec("BEGIN TRANSACTION;");
      try {
        for (const item of items) {
          if (!item.oneLine?.trim() || !item.quote?.trim()) continue;
          const code = `R-${String(seq).padStart(3, "0")}`;
          seq += 1;
          const id = `ext-${code.toLowerCase()}-${crypto.randomBytes(2).toString("hex")}`;
          const appliesTo = item.appliesTo?.trim() || "T2";
          const falsifiedWhen =
            item.falsifiedWhen?.trim() || "客观反例或前提失效时";
          const unlockCondition =
            TRIGGER_BOOK_UNLOCK_CONDITIONS[item.book] ?? null;

          stmt.run(
            id,
            code,
            `${code} ${item.oneLine.trim()}`,
            item.oneLine.trim(),
            `${item.oneLine.trim()}（适用：${appliesTo}；失效条件：${falsifiedWhen}）`,
            item.book.trim(),
            item.chapter?.trim() || "正文提炼",
            item.quote.trim(),
            appliesTo,
            falsifiedWhen,
            `适用：${appliesTo} | 失效：${falsifiedWhen}`,
            unlockCondition ? 1 : 0,
            unlockCondition,
            now
          );
          insertedCodes.push(code);
        }
        db.exec("COMMIT;");
      } catch (err) {
        db.exec("ROLLBACK;");
        throw err;
      }

      return {
        saved: true,
        insertedCount: insertedCodes.length,
        codes: insertedCodes,
      };
    });

    return NextResponse.json(result);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save extracted rules";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as { id?: string; ruleStatus?: RuleStatus };
    if (
      !body.id ||
      !body.ruleStatus ||
      !VALID_STATUSES.includes(body.ruleStatus)
    ) {
      return NextResponse.json(
        { error: "Invalid rule update payload" },
        { status: 400 }
      );
    }
    await withTenantDb(async () => {
      const db = getDb();
      db.prepare("UPDATE rules SET rule_status = ? WHERE id = ?").run(
        body.ruleStatus!,
        body.id!
      );
    });
    return NextResponse.json({ id: body.id, ruleStatus: body.ruleStatus });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update rule status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
