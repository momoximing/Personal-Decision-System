import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  ACTIVE_DB_COOKIE,
  getAuthAccounts,
  isMasterDb,
  isValidDbFilename,
  resolveAccountLabelByDb,
} from "@/lib/auth";
import { getDb, runWithTenantDb } from "@/lib/db/sqlite";
import { ensureBooksIndexed } from "@/lib/db/book-indexer";

export async function GET() {
  const cookieStore = await cookies();
  const activeDb = cookieStore.get(ACTIVE_DB_COOKIE)?.value;
  if (!isValidDbFilename(activeDb)) {
    return NextResponse.json({ authenticated: false });
  }
  return NextResponse.json({
    authenticated: true,
    dbFileName: activeDb,
    accountLabel: resolveAccountLabelByDb(activeDb),
    isMaster: isMasterDb(activeDb),
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { password?: string };
    const password = typeof body.password === "string" ? body.password.trim() : "";

    const accounts = getAuthAccounts();
    const matchedDb = Object.prototype.hasOwnProperty.call(accounts, password)
      ? accounts[password]
      : null;

    if (!matchedDb || !isValidDbFilename(matchedDb)) {
      return NextResponse.json(
        { error: "访问口令无效，请核对后重试" },
        { status: 401 }
      );
    }

    // Initialize tenant SQLite DB (with 69 canonical rules) and shared read-only book index immediately
    await runWithTenantDb(matchedDb, () => {
      getDb(matchedDb);
      ensureBooksIndexed();
    });

    const response = NextResponse.json({
      ok: true,
      dbFileName: matchedDb,
      accountLabel: resolveAccountLabelByDb(matchedDb),
      isMaster: isMasterDb(matchedDb),
    });

    const forwardedProto = req.headers.get("x-forwarded-proto");
    const isHttps = forwardedProto === "https" || req.url.startsWith("https://");

    response.cookies.set({
      name: ACTIVE_DB_COOKIE,
      value: matchedDb,
      httpOnly: true,
      sameSite: "lax",
      secure: isHttps,
      path: "/",
      maxAge: 60 * 60 * 24 * 14,
    });

    return response;
  } catch (err) {
    const message = err instanceof Error ? err.message : "登录验证失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set({
    name: ACTIVE_DB_COOKIE,
    value: "",
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
