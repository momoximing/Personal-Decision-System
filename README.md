<p align="center">
  <img src="public/logo.png" width="80" alt="个人决策审计系统" />
</p>

# 个人决策审计系统（Personal Decision System）

> **结构已搭好，验证还很薄，正在积累案例。**

> **线上内测**：[`https://decision.xyt080108.xyz`](https://decision.xyt080108.xyz)（当前为**邀请制闭测**，一人一库物理隔离的独立 SQLite 账本与服务端托管密钥；如需体验口令请联系作者获取）

这是一个移动端优先（Mobile-First）的**个人决策账本与严苛审计系统**。它不是讨好情绪的普通聊天机器人，而是一套受书库实证与严格状态机约束的决策脚手架，用来防止爆仓、事后合理化（Post-Hoc Rationalization）与规则膨胀。

---

## 核心哲学（Philosophy）

### 1. 严苛审计官（Harsh Auditor）
* **禁止迎合**：主动扮演魔鬼代言人，质疑前提、揭露幸存者偏差与不对称下行风险。
* **白名单实证约束**：所有正式依据（Citations）必须来自 `rules` 数据库中「有逐字原话」的书库规则（当前总书库统计口径：**47 本书**，其中 19 本已提炼出 **69 条规则**、27 本暂未提炼；规则状态严格区分 **「原著已溯源」** 与个人案例 **「实战验证」**），严禁将个人笔记或未核验片段混作权威出处，杜绝编造章节。
* **对话状态机驱动**：工作台强制按 `受理 (INTAKE) → 定级 (CLARIFY) → 质询 (DEBATE) → 裁决 (SYNTHESIS) → 修订 (REFINEMENT)` 五阶段推进，对任何条款有异议可直接反驳触发局部重绘。

### 2. 三道核心风险闸门（3 Risk Gates）
1. **T0 风险门（R · E · F）**：从可逆性（R）、敞口规模（E）、负荷/唤醒度（F）三维定量定级（`R=3` 或 `E=3` 即触发 `Tier 3`）。当处于 **热唤醒（Hot）+ 一号门不可逆（Type 1）** 时，系统在裁决前强制置顶**默认暂停卡（Pause Card）**。
2. **T5 系统校验门（R-065 ~ R-069）**：强制检验逐字引文数（Tier 2+ 需 ≥2 条逐字原话，否则降级并显式声明「本回答无逐字原话，属推断」）、≥3 项正反翻转未知变量、≤2 个绑定可观测变量的概念、1–3 条 72 小时可证伪信号以及 10 段式输出完整性。
3. **T7 禁令门（Prohibition Gate）**：触及违法、未授权越权或背信违约红线时，直接输出拒绝卡（`tier=0, status=refused`），不予推演。

### 3. 固定 10 段式《结论卡》与防事后合理化
每次审计最终收敛为结构化《结论卡》（顶部附可点选实时重算的 R/E/F 门）：
1. 核心裁决  
2. 分类矩阵与执行顺序（14 标准类目 + 2 横切闸门，含易混类轻提示）  
3. 原书实证引文（`R-065` 白名单校验）  
4. 概念与可观测变量绑定（`R-067`）  
5. 魔鬼反方论证（≥80 字强对抗）  
6. 未知变量与 A/B 翻转分支（`R-066`）  
7. 最小可执行动作  
8. 硬性退出线 / 止损条件  
9. 外部性与代价承担者  
10. 72 小时可证伪观察信号（`R-068`）

账本（Ledger）在 T+7 复盘中将**过程质量**与**结果质量**彻底解耦，并在样本量 `< 30` 时强制显示「样本不足，不作结论」，杜绝过拟合与结果偏误。

---

## 技术架构（Architecture）

* **前端与交互**：Next.js 15（App Router + React 19 + TypeScript）、Tailwind CSS v4（`typography` 排版 + 柔和 Zinc/Stone 日夜双主题）、Framer Motion 弹簧物理交互、4 栏持久化底部导航（无左右分屏）。
* **数据库与双索引检索**：Node.js 原生单文件 SQLite（`node:sqlite`）+ **FTS5 双索引**（`trigram` 子串索引 + `Intl.Segmenter("zh-CN")` 中文分词 `unicode61` 索引）。
* **LLM 无关的 MCP 路由层**：内置 `/api/mcp`（JSON-RPC 2.0）与多引擎适配器，可在「安全」页无缝切换 DeepSeek、Claude、Gemini 或零密钥本地书库引擎。
* **Hermes 反思记忆层**：T+7 复盘时静默提炼用户认知盲区与「推的」候选规则。

---

## 快速开始（Getting Started）

### 1. 安装依赖
```bash
pnpm install
```

### 2. 初始化数据库（双版本任选其一）
本仓库不包含版权书籍全文、个人账本记录或密钥文件。请先选择一种数据库初始化模式：

* **方式 A：空框架版（Empty Framework）** —— 仅含数据库结构与 8 条核心系统流程规则（`R-055`、`R-063`~`R-069`），适合从零构建个人规则库：
```bash
pnpm run db:init-empty
```

* **方式 B：预置规则版（Seeded Version）** —— 预装 69 条结构化规则（`R-001`~`R-069`，涵盖 L0/L4/L5 与触发式书目锁）：
```bash
pnpm run db:init-seeded
```

### 3. 启动本地服务
```bash
pnpm run dev
```
打开浏览器访问 `http://localhost:3000`。

### 4. 自备书库与实时解析（BYOB · Bring Your Own Books）
1. 进入底部导航 **「安全」→「MCP 与书库」**，配置你的模型 API Key（DeepSeek / Claude / Gemini，或保持「本地书库」离线运行）。
2. 在 **「书籍解析与观点提取（MCP 实时建库）」** 区域上传你自备的 `.txt` 原书：
   * 系统自动完成分块并写入 SQLite FTS5 双索引；
   * 通过 MCP 调用 LLM 自动识别真实书名；
   * 点击提炼候选决策规则 / 金句，勾选确认后即可直接写入你的「规则」页供日常审计引用。

---

## 线上内测与本地离线 Demo

* **线上完整版（邀请制闭测）**：[`https://decision.xyt080108.xyz`](https://decision.xyt080108.xyz)  
  采用一人一库物理隔离（每个访问口令路由至独立 `.db` SQLite 账本）与服务端密钥托管，共享只读原书 FTS5 双索引。内测口令仅通过作者私下发放，仓库内不包含任何真实口令或 API Key。
* **本地静态单文件预览（`demo/index.html`）**：  
  内嵌 `scripts/seed-rules.mjs` 的 69 条开源规则，使用浏览器 `localStorage` 演示五阶段状态机、R/E/F 风险门与 10 段式结论卡（确定性规则引擎，无需后端或密钥）。完整版（LLM 对话、47 本书库 FTS5 双索引检索、MCP 路由、Hermes 反思记忆）请按上方步骤运行 Next.js 或访问内测站点。

若规则更新后需要刷新离线 `demo/index.html`：

```bash
node -e 'const fs=require("node:fs"),{DatabaseSync}=require("node:sqlite");const db=new DatabaseSync("data/decision_ledger.db",{readOnly:true});const rows=db.prepare("SELECT code,layer,source_kind,one_line,book_ref,chapter,verbatim_quote,applies_to,falsified_when,state FROM rules ORDER BY code").all();db.close();const rules=rows.map(r=>({code:r.code,layer:r.layer,kind:r.source_kind,one:r.one_line,book:r.book_ref,chapter:r.chapter,quote:r.verbatim_quote,applies:r.applies_to,falsified:r.falsified_when,state:r.state}));fs.writeFileSync("demo/rules.json",JSON.stringify(rules,null,2));const tpl=fs.readFileSync("demo/index.template.html","utf8");fs.writeFileSync("demo/index.html",tpl.replace("/*RULES_JSON*/[]",JSON.stringify(rules)));'
```

> 注意：该脚本仅**只读**导出 `rules` 表，不会读取个人账本记录、访问口令或聊天历史；导出的规则数据来自开源脚本，可安全提交。
