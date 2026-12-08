import json, re, urllib.request, urllib.error, time, http.cookiejar, sys

BASE = "http://127.0.0.1:3099"
env = open("/srv/decision-system/.env").read()
raw = re.search(r"^AUTH_ACCOUNTS=(.*)$", env, re.M).group(1).strip().strip("'\"")
acct = json.loads(raw)
pass_for = {v: k for k, v in acct.items()}

def session(db):
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    req = urllib.request.Request(BASE + "/api/auth", data=json.dumps({"password": pass_for[db]}).encode(), method="POST")
    req.add_header("Content-Type", "application/json")
    with op.open(req, timeout=60) as r:
        return op, json.loads(r.read().decode())

def call(op, path, method="GET", body=None):
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method)
    req.add_header("Content-Type", "application/json")
    t0 = time.time()
    try:
        with op.open(req, timeout=240) as r:
            return r.status, r.read().decode(), time.time() - t0
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), time.time() - t0

print("== 1. guest_6 登录")
op6, g = session("guest_6.db")
print("   isMaster =", g.get("isMaster"), "| label =", g.get("accountLabel"), "| db =", g.get("dbFileName"))

print("\n== 2. guest_6 三个写接口")
for path, method, body in [
    ("/api/books", "POST", {"directory": ""}),
    ("/api/settings", "PUT", {}),
    ("/api/books/ingest", "POST", {"fileName": "x.txt", "content": "y" * 60}),
]:
    st, b, dt = call(op6, path, method, body)
    print(f"   {method} {path} -> {st} {b[:90]}")

print("\n== 3. guest_6 读取（应放行）")
st, b, dt = call(op6, "/api/books")
stats = json.loads(b)
print("   GET /api/books ->", st, "| 总数", stats["totalCorpusBooks"], "= 已提炼", stats["activeExtractedBooks"], "+ 未提炼", stats["unextractedBooks"],
      "| 一致:", stats["totalCorpusBooks"] == stats["activeExtractedBooks"] + stats["unextractedBooks"])
print("   missingBooks:", stats.get("missingBooks"), "| 思考，快与慢 在库:", any("思考，快与慢" in x["title"] for x in stats["books"]))

print("\n== 4. 主账本登录态（不写业务数据）")
opm, m = session("decision_ledger.db")
print("   isMaster =", m.get("isMaster"), "| label =", m.get("accountLabel"))

print("\n== 5. guest_6 推演：大三寒假接远程实习还是准备考研")
turns = [
    "我大三，寒假两个月，在纠结是接一个远程实习还是准备考研，两边都想要",
    "远程实习一周要 25 小时，考研目标院校是本校同专业。我绩点 3.4/4，家里希望我考研。",
    "实习给的钱不多，3000 一个月，但能写进简历。考研如果失败我打算春招再找。",
    "那我先接实习，考研往后放一年。",
]
messages, state, card = [], "INTAKE", None
for i, t in enumerate(turns, 1):
    messages.append({"role": "user", "content": t})
    st, b, dt = call(op6, "/api/chat", "POST", {"messages": messages, "currentState": state, "currentCard": card})
    if st != 200:
        print("   T%d 失败 %s %s" % (i, st, b[:200])); break
    d = json.loads(b)
    reply = d.get("reply", "")
    state, card = d.get("nextState", state), d.get("card")
    cits = d.get("citationsUsed") or []
    print(f"   T{i} {st} {dt:.1f}s state={state} card={'YES' if card else 'null'} 引用={[c['book'] for c in cits]}")

if card:
    print("   conclusion:", str(card.get("conclusion"))[:100])
    print("   tier:", card.get("tier"))
    print("   citations:", [c.get("book") for c in card.get("citations") or []])
    print("   falsification:", card.get("falsification"))
