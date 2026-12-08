#!/usr/bin/env python3
"""2026-12-08 局部数据修正（只改字段，不重建、不清空、不触碰对话与案例）

1) 书名错字：思考快与慢 -> 思考，快与慢
   - books.title / book_chunks.book_title / rules.book_ref
2) 规则状态口径：把「从原著提炼」的初始规则状态 已验证有效 -> 原著已溯源
   - 仅限 source_kind = '有逐字原话' 的行（用户自己改过的其它状态不动）

用法：
  python3 scripts/migrate-20261208.py            # 对 data/ 下全部账本执行
  python3 scripts/migrate-20261208.py --dry      # 只报告
  python3 scripts/migrate-20261208.py --only decision_ledger.db
"""
import glob
import os
import sqlite3
import sys

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
OLD_TITLE = "思考快与慢"
NEW_TITLE = "思考，快与慢"
OLD_STATUS = "已验证有效"
NEW_STATUS = "原著已溯源"


def migrate(db_path: str, dry: bool) -> None:
    conn = sqlite3.connect(db_path, timeout=15)
    conn.execute("PRAGMA busy_timeout = 15000")
    try:
        rows = {
            "books.title": conn.execute(
                "SELECT COUNT(*) FROM books WHERE title LIKE ?", (f"%{OLD_TITLE}%",)
            ).fetchone()[0],
            "book_chunks.book_title": conn.execute(
                "SELECT COUNT(*) FROM book_chunks WHERE book_title LIKE ?", (f"%{OLD_TITLE}%",)
            ).fetchone()[0],
            "rules.book_ref": conn.execute(
                "SELECT COUNT(*) FROM rules WHERE book_ref LIKE ?", (f"%{OLD_TITLE}%",)
            ).fetchone()[0],
            "rules.status": conn.execute(
                "SELECT COUNT(*) FROM rules WHERE rule_status = ? AND source_kind = '有逐字原话'",
                (OLD_STATUS,),
            ).fetchone()[0],
        }
        print(f"\n== {os.path.basename(db_path)}")
        for k, v in rows.items():
            print(f"   {k}: {v} 行待修正")
        if dry:
            return
        with conn:
            conn.execute("UPDATE books SET title = REPLACE(title, ?, ?) WHERE title LIKE ?",
                         (OLD_TITLE, NEW_TITLE, f"%{OLD_TITLE}%"))
            conn.execute("UPDATE book_chunks SET book_title = REPLACE(book_title, ?, ?) WHERE book_title LIKE ?",
                         (OLD_TITLE, NEW_TITLE, f"%{OLD_TITLE}%"))
            conn.execute("UPDATE rules SET book_ref = REPLACE(book_ref, ?, ?) WHERE book_ref LIKE ?",
                         (OLD_TITLE, NEW_TITLE, f"%{OLD_TITLE}%"))
            conn.execute(
                "UPDATE rules SET rule_status = ? WHERE rule_status = ? AND source_kind = '有逐字原话'",
                (NEW_STATUS, OLD_STATUS),
            )
        # 校验：应无残留
        left = conn.execute("SELECT COUNT(*) FROM books WHERE title LIKE ?", (f"%{OLD_TITLE}%",)).fetchone()[0]
        left += conn.execute("SELECT COUNT(*) FROM rules WHERE book_ref LIKE ?", (f"%{OLD_TITLE}%",)).fetchone()[0]
        print(f"   完成，残留 {left} 处（应为 0）")
    finally:
        conn.close()


def main() -> None:
    dry = "--dry" in sys.argv
    only = None
    if "--only" in sys.argv:
        only = sys.argv[sys.argv.index("--only") + 1]
    targets = sorted(glob.glob(os.path.join(DATA_DIR, "*.db")))
    if only:
        targets = [t for t in targets if os.path.basename(t) == only]
    print(f"目标账本：{[os.path.basename(t) for t in targets]}  dry={dry}")
    for path in targets:
        migrate(path, dry)


if __name__ == "__main__":
    main()
