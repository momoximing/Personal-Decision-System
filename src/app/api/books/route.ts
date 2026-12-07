import { NextResponse } from "next/server";
import {
  ensureBooksIndexed,
  reindexBooks,
} from "@/lib/db/book-indexer";

export async function GET() {
  try {
    // Only returns metadata (titles, chunk counts, directory) — never full book text
    const stats = ensureBooksIndexed();
    return NextResponse.json(stats);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to read book index stats";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const stats = reindexBooks(
      typeof body.directory === "string" ? body.directory : undefined
    );
    return NextResponse.json(stats);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to reindex books";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
