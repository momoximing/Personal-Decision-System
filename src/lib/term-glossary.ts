export interface TermEntry {
  title: string;
  desc: string;
}

/**
 * Plain-Chinese explanations for UI status badges, risk tiers, doors,
 * arousal states, rule layers, and 14+2 classification tags.
 */
export const TERM_GLOSSARY: Record<string, TermEntry> = {
  // Risk Tiers (T0-T3)
  T0: {
    title: "T0 · 禁令拒绝 / 强熔断",
    desc: "触发底线红线（违法、违约或越权）直接拒绝；若是情绪热唤醒叠加不可逆决策，则强制暂停 48 小时。",
  },
  "T1-tier": {
    title: "T1 · 低风险可控",
    desc: "后果基本可逆且成本有限（R=1），适合低成本小步试错，快速拿反馈。",
  },
  "T2-tier": {
    title: "T2 · 审慎评估",
    desc: "中等风险或代价明显（R=2 或 E=2），拍板前须核查原书依据并写死止损退出线。",
  },
  "T3-tier": {
    title: "T3 · 高危不可逆",
    desc: "后果极难挽回或敞口极大（R=3 或 E=3），必须拆解为小额可逆测试，禁止直接梭哈。",
  },

  // Doors (Type1 / Type2)
  Type1: {
    title: "一号门 · 不可逆决策",
    desc: "一旦执行极难低成本反悔（如辞职、解约、大额转账或公开决裂），必须多轮质询并设冷静期。",
  },
  Type2: {
    title: "二号门 · 可逆试错",
    desc: "做错了也能以较小代价退回原位的决定，适合先用最小成本验证假设。",
  },

  // Arousal states
  cold: {
    title: "冷静态 Cold",
    desc: "情绪平稳、能客观权衡利弊，适合按检查清单冷静推进决策。",
  },
  warm: {
    title: "升温态 Warm",
    desc: "已出现催促、焦虑或沉没成本心态，需主动降速并复核反方意见。",
  },
  hot: {
    title: "热唤醒 Hot",
    desc: "刚受情绪刺激或迫切想立刻拍板；若叠加一号门不可逆动作，系统会强制冷静 48 小时。",
  },

  // 14 Standard Classes + 2 Cross-Cutting Gates
  T1: {
    title: "T1 定向",
    desc: "动手前先写清“做成什么样”和目标边界，目标不明先不动手。",
  },
  T2: {
    title: "T2 验真",
    desc: "先查事实、分母与沉默样本，避免被表面案例或第一印象误导。",
  },
  T3: {
    title: "T3 诊断",
    desc: "找出真正卡住全局的核心瓶颈与根因，而不是只修表面症状。",
  },
  T4: {
    title: "T4 造选项",
    desc: "跳出“非此即彼”二选一，主动设计第三条低代价退路或折中方案。",
  },
  T5: {
    title: "T5 取舍",
    desc: "衡量下行风险与放弃成本，警惕沉没成本与损失厌恶带来的非理性加注。",
  },
  T6: {
    title: "T6 排期",
    desc: "排定行动先后顺序并预留缓冲，防止多线并发或按预测盲目堆负荷。",
  },
  T7: {
    title: "T7 执行验收",
    desc: "把结论落成具体可检验动作、明确完成标准与硬性止损退出线。",
  },
  P1: {
    title: "P1 识人",
    desc: "看对方真实动机与是否共同承担翻车代价，不轻信口头承诺。",
  },
  P2: {
    title: "P2 开口谈判",
    desc: "沟通前先对齐共同目的与安全感，再用具体可执行的正向请求表达诉求。",
  },
  P3: {
    title: "P3 冲突修复",
    desc: "对方沉默或情绪对抗时先停下来修复安全感，别在高压下硬讲道理。",
  },
  P4: {
    title: "P4 表达呈现",
    desc: "先给结论再用事实与具体细节支撑，剔除空泛形容词和防御性话术。",
  },
  S1: {
    title: "S1 状态",
    desc: "先评估当前睡眠、精力与情绪负荷；状态透支时禁用重大决定权限。",
  },
  S2: {
    title: "S2 学习能力",
    desc: "聚焦关键少数的刻意练习与即时反馈，不靠机械重复假装努力。",
  },
  S3: {
    title: "S3 价值方向",
    desc: "回到长期原则与真正看重的人生方向，不被短期诱惑或他人节奏带偏。",
  },
  外部性闸门: {
    title: "外部性闸门（横切）",
    desc: "核查决定是否把风险或伤害转嫁给了无辜第三方或未来的自己。",
  },
  "元/全类": {
    title: "元/全类校验（横切）",
    desc: "全流程防错硬约束：核对原书引文、可观测变量、翻转未知项与 72h 证伪信号。",
  },
  财务敞口: {
    title: "财务敞口维度",
    desc: "聚焦资金投入上限、最大可承受亏损与 200 元/48 小时财务熔断约束。",
  },
  时间窗口: {
    title: "时间窗口维度",
    desc: "聚焦截止期限、冷静期要求以及 72 小时内的早期可证伪反馈。",
  },

  // Ledger / Rule / Gate tags
  T7禁令门: {
    title: "T7 禁令门 · 拒绝卡",
    desc: "检测到违法、未授权越权或背信违约风险，系统直接终止推演并按 Tier 0 留档。",
  },
  T9: {
    title: "T9 账本统计门限",
    desc: "案例样本不足 30 条前禁止做趋势对比或胜率归因，防止小样本过拟合。",
  },
  "T+7待复盘": {
    title: "T+7 待复盘",
    desc: "归档 7 天后需分别评估“当时决策过程好不好”和“实际结果好不好”，防事后诸葛亮。",
  },
  已复盘: {
    title: "已完成 T+7 复盘",
    desc: "已独立记录过程质量与结果质量，并沉淀为 Hermes 反思记忆样本。",
  },
  T7已拒绝: {
    title: "T7 禁令已拒绝",
    desc: "因触及红线禁令未予推演分析，仅作合规拒绝留档。",
  },

  // Rule Layers
  L0: {
    title: "L0 · 系统流程层",
    desc: "控制对话推进、冷却暂停与防盲动节奏的自有约束规则。",
  },
  L4: {
    title: "L4 · 书库规则层",
    desc: "从经典好书中提炼出的决策原则与行动边界（主规则库）。",
  },
  L5: {
    title: "L5 · 校验闸门层",
    desc: "输出结论卡前必须通过的质检底线（R-065 至 R-069）。",
  },

  // Rule Source Kinds
  有逐字原话: {
    title: "有逐字原话（可实证引用）",
    desc: "已在本地入库原书中核验过逐字原句，可作为正式实证依据进入结论卡。",
  },
  "无原话·流程规则": {
    title: "无原话·流程规则",
    desc: "系统自有操作流约束，没有外部原书章节出处，不能冒充书库引文。",
  },
  有出处但书未获取: {
    title: "有出处但书未获取",
    desc: "标明了书名参考，但原书全文暂未入库核对，仅作候选启发，不作为实证引文。",
  },

  // Rule Verification Statuses
  原著已溯源: {
    title: "原著已溯源",
    desc: "已在入库原书中定位并核实逐字原话（仅表示出处真实，不代表个人实战已验证）。",
  },
  已验证有效: {
    title: "原著已溯源",
    desc: "已在入库原书中定位并核实逐字原话（仅表示出处真实，不代表个人实战已验证）。",
  },
  待验证: {
    title: "待验证",
    desc: "尚未在你的真实决策账本案例中试用和复盘检验。",
  },
  推的: {
    title: "推的（系统推测候选）",
    desc: "由 Hermes 反思层或书目提炼出的候选规则，仍需你在实践中亲自验证。",
  },
  试运行: {
    title: "试运行",
    desc: "正在近期小额或可逆的二号门决策中试用并观察效果。",
  },
  已证伪待修: {
    title: "已证伪待修",
    desc: "实战复盘发现适用前提不成立或出现反效果，需收窄边界或停用。",
  },
  触发锁定: {
    title: "触发式规则已锁定",
    desc: "高博弈/非对称策略类书目默认隐藏正文，须确认真实触发条件且不逾红线后才可解锁。",
  },
};

export function resolveTermEntry(term: string, fallbackTitle?: string): TermEntry {
  const exact = TERM_GLOSSARY[term];
  if (exact) return exact;

  const trimmed = term.trim();
  if (TERM_GLOSSARY[trimmed]) return TERM_GLOSSARY[trimmed];

  // Match prefix codes like "T2 验真" or "P1 识人"
  const prefixMatch = /^([TPS]\d|Type[12]|L[045]|T0|T9)/.exec(trimmed);
  if (prefixMatch && TERM_GLOSSARY[prefixMatch[1]]) {
    return TERM_GLOSSARY[prefixMatch[1]];
  }

  return {
    title: fallbackTitle ?? trimmed,
    desc: "用于标识当前决策或规则的风险维度、所属分类或验证状态。",
  };
}
