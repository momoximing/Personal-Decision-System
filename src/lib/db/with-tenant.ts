import { cookies } from "next/headers";
import {
  ACTIVE_DB_COOKIE,
  DEFAULT_DB_FILE,
  isValidDbFilename,
} from "@/lib/auth";
import { runWithTenantDb } from "@/lib/db/sqlite";
import { ensureBooksIndexed } from "@/lib/db/book-indexer";

export async function resolveTenantDbFromCookie(): Promise<string> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ACTIVE_DB_COOKIE)?.value;
  if (isValidDbFilename(raw)) {
    return raw;
  }
  return DEFAULT_DB_FILE;
}

/**
 * Executes an API route handler bound strictly to the tenant SQLite DB from `active_db` cookie,
 * ensuring the shared read-only book corpus is indexed for that DB.
 */
export async function withTenantDb<T>(
  fn: (dbFileName: string) => Promise<T>,
  options?: { ensureBooks?: boolean }
): Promise<T> {
  const dbFileName = await resolveTenantDbFromCookie();
  return runWithTenantDb(dbFileName, async () => {
    if (options?.ensureBooks) {
      ensureBooksIndexed();
    }
    return fn(dbFileName);
  });
}
