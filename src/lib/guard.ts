import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { ACTIVE_DB_COOKIE, isMasterDb, isValidDbFilename } from "./auth";

/** 从 cookie 读出当前会话绑定的账本文件名（未经校验返回 null） */
export async function getSessionDb(): Promise<string | null> {
  const cookieStore = await cookies();
  const active = cookieStore.get(ACTIVE_DB_COOKIE)?.value;
  return isValidDbFilename(active) ? active : null;
}

export async function isMasterSession(): Promise<boolean> {
  return isMasterDb(await getSessionDb());
}

export const GUEST_FORBIDDEN_MESSAGE = "访客账号仅支持只读模式";

/**
 * 写操作 API 的硬拦截：非主账本一律 403。
 * 返回 NextResponse 表示已拦截，调用方 `if (blocked) return blocked;` 即可。
 */
export async function requireMaster(): Promise<NextResponse | null> {
  if (await isMasterSession()) return null;
  return NextResponse.json(
    { error: GUEST_FORBIDDEN_MESSAGE, code: "GUEST_READ_ONLY" },
    { status: 403 }
  );
}
