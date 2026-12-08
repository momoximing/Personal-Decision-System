import { NextResponse } from "next/server";
import { ensureBooksIndexed, reindexBooks } from "@/lib/db/book-indexer";
import { withTenantDb } from "@/lib/db/with-tenant";
import { requireMaster } from "@/lib/guard";

export async function GET() {
  try {
    const stats = await withTenantDb(async () => ensureBooksIndexed());
    return NextResponse.json(stats);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to read book index stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  const blocked = await requireMaster();
  if (blocked) return blocked;
  try {
    const body = await req.json().catch(() => ({}));
    const stats = await withTenantDb(async () =>
      reindexBooks(
        typeof body.directory === "string" ? body.directory : undefined
      )
    );
    return NextResponse.json(stats);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reindex books";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
