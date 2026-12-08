export const ACTIVE_DB_COOKIE = "active_db";
export const DEFAULT_DB_FILE = "decision_ledger.db";

// 账号映射只从环境变量读取：AUTH_ACCOUNTS = {"<口令>": "<账本文件名>.db"}
// 2026-12-07：移除内置兜底账号（原 FALLBACK_ACCOUNTS 含旧口令残留，已整体删除）。
// 现在环境变量缺失或解析失败 = 无可用账号（返回空表），不再回退到任何硬编码口令。
export function getAuthAccounts(): Record<string, string> {
  const raw = process.env.AUTH_ACCOUNTS;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const valid: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (
        typeof key === "string" &&
        key.trim() !== "" &&
        typeof val === "string" &&
        /^[a-zA-Z0-9_-]+\.db$/.test(val)
      ) {
        valid[key] = val;
      }
    }
    return valid;
  } catch {
    return {};
  }
}

export function isValidDbFilename(dbFileName: string | undefined | null): dbFileName is string {
  if (!dbFileName) return false;
  if (!/^[a-zA-Z0-9_-]+\.db$/.test(dbFileName)) return false;
  const allowed = new Set(Object.values(getAuthAccounts()));
  return allowed.has(dbFileName);
}

// 显示名只看目标账本文件名，绝不回显口令本身。
const ACCOUNT_LABELS: Record<string, string> = {
  "decision_ledger.db": "主账本",
  "guest_1.db": "访客1",
  "guest_2.db": "访客2",
  "guest_3.db": "访客3",
};

// 角色判定：只有主账本拥有写权限（重建索引 / 保存配置 / 上传原书）。
export function isMasterDb(dbFileName: string | undefined | null): boolean {
  return dbFileName === DEFAULT_DB_FILE;
}

export function resolveAccountLabelByDb(dbFileName: string): string {
  const fixed = ACCOUNT_LABELS[dbFileName];
  if (fixed) return fixed;
  const guest = /^guest_(\d+)\.db$/.exec(dbFileName);
  if (guest) return `访客${guest[1]}`;
  return "访客";
}
