import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DB_PATH = path.resolve(process.cwd(), "data", "decision_ledger.db");

const RAW_R001_TO_R052 = [
  "R-001 先合作一次，不等对方先出牌 | 出处：合作的进化·善良性 | 原话：「有一个特性可以把得分相对高的程序和得分相对低的程序区别开来，它就是善良性，即从不首先背叛。」 | 适用：P2 | 失效：一次性、且对方已有背叛记录 | 状态：现役",
  "R-002 被背叛后立刻回应，但对方一改就恢复合作 | 出处：合作的进化·宽容性 | 原话：「相反地，冠军“一报还一报”只不宽容一步，而后便完全原谅那个背叛。在一次惩罚之后，它就让过去的过去了。」 | 适用：P2、P3 | 失效：对方无能力改变行为（结构性约束） | 状态：现役",
  "R-003 判断要不要继续，只算未来前景，不算已投入 | 出处：清醒思考的艺术·纠缠于沉没成本 | 原话：「投资越多，沉没成本就越大，将项目继续做下去的理由就越充分。」 | 适用：T5 | 失效：承诺已对外公开、退出成本另行计算 | 状态：现役",
  "R-004 有可比样本才给概率，样本不足就写「未知」 | 出处：超预测·概率训练章 | 原话：无原话·推断 | 适用：T2 | 失效：后果极端且不可逆（转 T5 用最坏情况法） | 状态：候选",
  "R-005 把流程步骤分三类：创造价值的 / 不创造价值但暂时免不了的 / 不创造价值且能立刻去掉的，先砍第三类 | 出处：精益思想·价值流分析 | 原话：「价值流分析几乎总能显示出沿价值流的三种活动方式...（2型浪费）。」 | 适用：T3、T7 | 失效：步骤本身受法律/安全强制约束 | 状态：现役",
  "R-006 先站在接受者立场定义价值，再谈怎么改进 | 出处：精益思想·精益企业目标 | 原话：「首先，为消费者正确地确定价值...」 | 适用：T1、T3 | 失效：接受者不明时先做 T1 | 状态：现役",
  "R-007 判断一件事有多重要/多可能，先问「我想到它，是因为它常见，还是因为它好想起来」 | 出处：思考快与慢·可得性法则 | 原话：「人们是根据从记忆中提取信息的容易程度来估测事情的重要程度的...」 | 适用：T2 | 失效：有完整统计数据时直接用数据 | 状态：现役",
  "R-008 评估一个决定好不好，看当时的过程，不看后来的结果 | 出处：思考快与慢·后见之明 | 原话：「后见之明的偏见对决策者的评估行为有着恶劣影响...」 | 适用：T5 | 失效：结果主要由运气主导、过程无记录时，只记录不评判 | 状态：现役",
  "R-009 拿到新消息，先写下你原本的判断，再让它调整，别让消息直接定案 | 出处：信号与噪声·贝叶斯推理 | 原话：「你需要预测贝叶斯定理中所说的先验概率...」 | 适用：T2 | 失效：证据压倒性时可跳过 | 状态：现役",
  "R-010 样本少的时候看出的“规律”，多半是把噪声当信号 | 出处：信号与噪声·过度拟合 | 原话：「在统计学中，将噪声误认为信号的行为被称为过度拟合。」 | 适用：T2、T3 | 失效：有大量样本外验证 | 状态：现役",
  "R-011 想稳又想留上行，就两头都做：最保守的一手 + 最冒险的一手，别取中间 | 出处：反脆弱·杠铃策略 | 原话：「混合高风险和高度保守行动的方法明显优于简单的中等风险的方法。」 | 适用：T4 | 失效：资源只够走一条路 | 状态：现役",
  "R-012 优先做「有权利、没义务」的安排：小成本买选择权，先不承诺兜底 | 出处：反脆弱·期权式不对称 | 原话：「买方“有权利但没有义务”，而卖方则是“有义务而没有权利”。」 | 适用：T4、P2 | 失效：对方要求对等承诺 | 状态：现役",
  "R-013 谁承担后果，谁才有资格做决定；不担后果的人最容易制造脆弱 | 出处：反脆弱·承担后果 | 原话：「社会最大的脆弱性制造者和最大的危机制造者，正是那些置身事外，不承担后果的人。」 | 适用：外部性闸门、P1 | 失效：后果已由合同明确分配 | 状态：现役",
  "R-014 想摸清对方，就少说，让他自己补全 | 出处：权力48法则·法则4 说的永远比需要的少 | 原话：「你说得越多，就越有可能说出愚蠢的话来。」 | 适用：P1、P2 | 失效：需要主动给信息换取信任时 | 状态：备选",
  "R-015 想改变对方，用行动，不用辩论 | 出处：权力48法则·法则9 要用行动取胜，莫靠辩论争赢 | 原话：「你认为通过口舌之辩就能获得的胜利，实际上却是代价高昂的胜利。」 | 适用：P1、P3 | 失效：纯事实分歧且对方愿意更新判断 | 状态：现役",
  "R-016 预判一个人会怎么做，看他怕谁（谁掌握他的后果），不看他说喜欢谁 | 出处：君主论·第十七章 | 原话：「人们爱戴君主，是基于他们自己的意志，而感到畏惧则是基于君主的意志。」 | 适用：P1 | 失效：对方没有任何可失去的东西时，不可测 | 状态：现役",
  "R-017 要让人怕你可以，别同时动他的东西；畏惧可行，仇恨不可 | 出处：君主论·第十七章 | 原话：「但是头一件是，他务必不要碰他人的财产...」 | 适用：P2、P3 | 失效：对方已受损并认定不公 | 状态：备选",
  "R-018 收入在涨、应收账款涨得更快，先查是不是放宽信用或压货 | 出处：财务诡计·收入操纵 | 原话：「当一家公司开始给客户提供非常慷慨的延期付款信用政策...」 | 适用：T2 | 失效：有真实回款/银行流水可核 | 状态：现役",
  "R-019 利润涨而经营现金流不涨，当红旗处理 | 出处：财务诡计·现金流 | 原话：「投资者本可以在阅读它的现金流量表时发现清晰的警示信息...」 | 适用：T2 | 失效：大额预收导致短期背离 | 状态：备选",
  "R-020 判断一条建议值多少，先看说这话的人承担不承担后果 | 出处：非对称风险·风险共担 | 原话：「如果有什么东西搞砸了，那么你得承受一部分伤害，付出一部分代价。」 | 适用：T2、P1、外部性闸门 | 失效：对方把后果写进了约定 | 状态：现役",
  "R-021 别设计“我拿上行、下行留给人”的安排 | 出处：非对称风险·对称性 | 原话：「同样一件事所产生的风险，对于每一个个体而言并不是对称的。」 | 适用：T4、外部性闸门 | 失效：双方已明确各自承担范围 | 状态：现役",
  "R-022 判断一项能力算不算专长：社会能不能培训别人来顶替你；能，就不是专长 | 出处：纳瓦尔宝典·专长 | 原话：「专长指的是无法通过培训获得的知识...」 | 适用：S3 | 失效：门槛来自证书/资质而非能力 | 状态：现役",
  "R-023 想要复利，先得有不需要别人许可就能用的杠杆：代码和媒体 | 出处：纳瓦尔宝典·杠杆 | 原话：「代码和媒体是不需要许可就能使用的杠杆。」 | 适用：T4、S3 | 失效：领域依赖现场或人力 | 状态：现役",
  "R-024 你看到的样本不等于全部：先问“谁没出现在这里” | 出处：黑天鹅·沉默的证据 | 原话：「你所看到的事物与真正存在的事物之间的差异。」 | 适用：T2 | 失效：样本是完整普查 | 状态：现役",
  "R-025 概率根本算不出来时，别硬算，只管减轻影响：买保险或退出 | 出处：黑天鹅·帕斯卡赌注 | 原话：「如果我的投资组合受到市场崩盘的影响...我能做的就只有购买保险，或者退出」 | 适用：T2、T5 | 失效：有可估概率的样本 | 状态：备选",
  "R-026 练习的难度要落在“有点难、努力一下能完成”那一档 | 出处：认知觉醒·拉伸区 | 原话：「我们每天都要做那些让自己感到有些困难但又可以通过努力来完成的事情...」 | 适用：S2 | 失效：已到考核期，需要按标准交付 | 状态：现役",
  "R-027 没有作品就没有反馈；用产出换反馈，别靠坚持 | 出处：认知觉醒·作品意识 | 原话：「科学的学习策略是产出作品、获取反馈。」 | 适用：S2、T7 | 失效：有明确考核标准或已有人验收 | 状态：现役",
  "R-028 动手前先写清“做成什么样”，方向不清不动手 | 出处：七个习惯·以终为始 | 原话：「以终为始说明在做任何事之前，都要先认清方向。」 | 适用：T1 | 失效：探索性试错，目标就是获取信息 | 状态：现役",
  "R-029 精力放在“我能影响的事”，不放在“我只能关心的事” | 出处：七个习惯·影响圈 | 原话：「积极主动的人专注于“影响圈”，他们专心做自己力所能及的事...」 | 适用：S1、T6 | 失效：确实存在必须等待的前置条件 | 状态：现役",
  "R-030 每次练习都要有“能判断成没成”的具体目标 | 出处：刻意练习·有目的的练习 | 原话：「连续三次，不犯任何错误，以适当的速度弹奏完曲子...」 | 适用：S2、T7 | 失效：探索期，目标就是摸清边界 | 状态：现役",
  "R-031 缺的不是信息量，是那套能装信息的结构（心理表征） | 出处：刻意练习·心理表征 | 原话：「心理表征是一种与我们大脑正在思考的某个物体...相对应的心理结构。」 | 适用：S2 | 失效：只需临时查一次的事实 | 状态：现役",
  "R-032 说事时把“我看到什么”和“我怎么评价”分开，混在一起对方只听见批评 | 出处：非暴力沟通·区分观察和评论 | 原话：「将观察和评论混为一谈，人们将倾向于听到批评，甚至会产生逆反心理。」 | 适用：P2、P3 | 失效：已进入正式书面/合同语境 | 状态：现役",
  "R-033 提要求说“要做什么”，不说“别做什么” | 出处：非暴力沟通·具体的请求 | 原话：「如果我们请求他人不做什么，对方也许会感到困惑，不知道我们到底想要什么。」 | 适用：P2、T7 | 失效：只是设定禁止性边界（如安全红线） | 状态：现役",
  "R-034 别凭感觉排时间：先记录两周实际花在哪 | 出处：卓有成效的管理者·认识你的时间 | 原话：「人们对时间的感觉往往不可靠。」 | 适用：T6 | 失效：已有可信的时间记录 | 状态：现役",
  "R-035 重要的事要留整块时间；碎着做等于白做，重做还得从头 | 出处：卓有成效的管理者·整块时间 | 原话：「如果每一次所花的时间少于这个极限，事情就做不好...再做就得从头开始。」 | 适用：T6、T7 | 失效：任务本身可以切片（如回消息） | 状态：现役",
  "R-036 表达先给结论，再给理由；顺序反了，对方一路都在猜你要说什么 | 出处：金字塔原理·自上而下表达 | 原话：「向读者介绍思想最有效的途径，是结论先行，自上而下表达。」 | 适用：P4 | 失效：对方需要先铺垫才不抵触 | 状态：现役",
  "R-037 对方一沉默或一开火，先修安全感，别再讲道理 | 出处：关键对话·安全感信号 | 原话：「对方失去安全感的信号（即表现出沉默或暴力倾向）。」 | 适用：P2、P3 | 失效：需要当场制止危险行为 | 状态：现役",
  "R-038 开口前先让对方确认“我们要的是同一件事”，否则内容再好也是施压 | 出处：关键对话·共同目的 | 原话：「安全感的第一个条件是共同目的...你关心他们的目标、利益和价值。」 | 适用：P2、P3 | 失效：对方本来就是对抗立场、无共同目标 | 状态：备选",
  "R-039 先说结论，下一层只回答这个结论引发的疑问 | 出处：金字塔原理·纵向关系 | 原话：「首先表达的主要思想，使受众产生疑问，而下一层次将回答这些疑问。」 | 适用：P4 | 失效：对方只要结论、不参与推理 | 状态：现役",
  "R-040 对方说没听懂，先查顺序，别急着补内容 | 出处：金字塔原理·表达顺序 | 原话：「如果读者认为你的文章条理不清，很可能是因为你表达思想的顺序与读者的理解力发生了矛盾」 | 适用：P4 | 失效：对方确实缺背景知识 | 状态：现役",
  "R-041 开场先给背景—冲突—疑问，再给答案 | 出处：金字塔原理·序言 | 原话：「你可以通过讲故事式的序言（前言、引言）确定初始问题」 | 适用：P4 | 失效：时间极短的即时回复 | 状态：现役",
  "R-042 焦虑多半来自模糊：把担心写成一句可判定的陈述 | 出处：认知觉醒·消除模糊 | 原话：「我强烈地意识到不能再这样下去了，我要让脑子变清晰，不再稀里糊涂」 | 适用：S1 | 失效：已有明确外部损失，需要处置而非梳理 | 状态：现役",
  "R-043 练习放在舒适区边缘，不在舒适区里重复 | 出处：认知觉醒·匹配 | 原话：「在舒适区边缘一点一点地扩展自己的能力范围」 | 适用：S1、S2 | 失效：只有 10 分钟且状态差 | 状态：现役",
  "R-044 默认设置是避难趋易，要主动选难一点的那边 | 出处：认知觉醒·天性 | 原话：「避难趋易——只做简单和舒适的事，喜欢在核心区域周边打转...」 | 适用：S1 | 失效：已连续高强度，需要恢复 | 状态：备选",
  "R-045 专长的判据：培训教不会 | 出处：纳瓦尔宝典·专长 | 原话：「专长指的是无法通过培训获得的知识」 | 适用：S3 | 失效：只是要一份可培训的技能谋生 | 状态：现役",
  "R-046 先追兴趣与热爱，别追热点 | 出处：纳瓦尔宝典·专长 | 原话：「要想有所专长，就要追求真正的兴趣和热爱，而不是盲目追逐热点」 | 适用：S3 | 失效：热点恰好就是你真实兴趣所在 | 状态：现役",
  "R-047 「已经投入这么多」是陷阱信号，不是继续的理由 | 出处：清醒思考的艺术·沉没成本 | 原话：「在我们已经投入特别多的时间、金钱、能量...沉没成本令人难以放手」 | 适用：T5 | 失效：投入本身是可变现资产 | 状态：现役",
  "R-048 亏损状态下别做决定：亏的痛天然大于赚的爽 | 出处：思考，快与慢·损失厌恶 | 原话：「对损失的反应比获得更强烈（损失厌恶）」 | 适用：T5、T2 | 失效：后果不可逆且需立刻止损 | 状态：备选",
  "R-049 管理者的时间不属于自己：先记录，再整块分配 | 出处：卓有成效的管理者·认识时间 | 原话：「有效管理者知道他们的时间属于组织，必须通过系统记录来消除时间浪费。」 | 适用：T6 | 失效：完全自主的时间段 | 状态：现役",
  "R-050 拉动式：下游要多少才做多少，别按预测堆 | 出处：精益思想·拉动 | 原话：「这就是说，下料机只有从冲压机处得到信号时才干活...」 | 适用：T6、T3 | 失效：交付周期极短、可一次做完 | 状态：现役",
  "R-051 一出现沉默或暴力，先修安全感再讲内容 | 出处：关键对话·保证安全 | 原话：「第二个原则是在对话过程中始终坚持维护安全感...」 | 适用：P3 | 失效：需要立即制止的伤害行为 | 状态：现役",
  "R-052 修复不必等正式道歉，一个解释或一个姿态就能启动 | 出处：关键对话·修复 | 原话：「它可以是一句道歉、一段解释、一个积极的目光交流...」 | 适用：P3 | 失效：是否需要正式书面道歉 | 状态：备选",
];

// Remaining canonical rules from the 5 strict Layer blocks: R-053..R-069
const REMAINING_CANONICAL_RULES = [
  // Layer 4: R-053..R-054
  {
    code: "R-053",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "面对偏离或争执，先确认自己真正想要的结果（共同目的）",
    book: "关键对话",
    chapter: "从心开始",
    quote: "在陷入冲突或情绪偏离时，自问我真正希望为自己、对方和这段关系得到什么。",
    appliesTo: "T1、P3",
    falsifiedWhen: "单方紧急安全事件需立即中止",
    state: "现役",
  },
  {
    code: "R-054",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "用书面个人使命宣言校准方向，不在短期诱惑里偏航",
    book: "七个习惯",
    chapter: "以终为始·个人使命宣言",
    quote: "制定一份个人使命宣言，明确你的人生价值观与核心原则，作为评判一切决定的准绳。",
    appliesTo: "T1、S3",
    falsifiedWhen: "长期环境根本剧变需重写底座",
    state: "现役",
  },
  // Layer 0: R-055 (Flow rule)
  {
    code: "R-055",
    layer: 0,
    sourceKind: "无原话·流程规则",
    oneLine: "任何不可逆或对外承诺的决定，事前写下退出条件与触发点，到期无变化就执行",
    book: null,
    chapter: "Layer 0 流程规则·退出线",
    quote: null,
    appliesTo: "T5、T7",
    falsifiedWhen: "完全可逆且无外部承诺的纯探索动作",
    state: "现役",
  },
  // Layer 4: R-056..R-062
  {
    code: "R-056",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "先找优势策略：那一手不管对方怎么做都不亏；找不到再去预测对方",
    book: "策略思维",
    chapter: "优势策略",
    quote: "无论对手采取什么策略，优势策略都能为你带来比其他任何选择更好的结果。",
    appliesTo: "T5、P1",
    falsifiedWhen: "博弈中不存在占优策略，必须进入混合策略均衡",
    state: "现役",
  },
  {
    code: "R-057",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "运用边缘政策施压前，必须确认自己承受得起最坏失控概率",
    book: "策略思维",
    chapter: "边缘政策",
    quote: "边缘政策的关键在于制造可信的失控风险，但前提是你能承受风险真正爆发的代价。",
    appliesTo: "T2、P1",
    falsifiedWhen: "失控代价等于爆仓或不可逆毁灭",
    state: "备选",
  },
  {
    code: "R-058",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "当意图容易被对手预测并反制时，采用不可预测的混合策略",
    book: "策略思维",
    chapter: "混合策略",
    quote: "在对抗博弈中，如果你的行动完全可以被对手预测，对方就能据此制定最优反制。",
    appliesTo: "P1",
    falsifiedWhen: "长期重复合作博弈（此时透明与可预测更有利）",
    state: "备选",
  },
  {
    code: "R-059",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "发现缺陷不直接返工掩盖，而是沿流程往下游追查根因",
    book: "精益思想",
    chapter: "保时捷质量攻势",
    quote: "一旦发现瑕疵立即追查源头并修复流程环节，而不是让缺陷继续流向下游。",
    appliesTo: "T3",
    falsifiedWhen: "一次性偶发外力扰动且无复发可能",
    state: "现役",
  },
  {
    code: "R-060",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "目标尚不清晰时，先做极低成本的小步试错，用真实反馈收敛方向",
    book: "反脆弱",
    chapter: "期权与试错",
    quote: "拥有大量小成本试错的选择权，能让你在不确定环境中从随机性里持续获益。",
    appliesTo: "T4",
    falsifiedWhen: "试错单次成本不可逆或超出 200 元熔断线",
    state: "现役",
  },
  {
    code: "R-061",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "拆解问题与表达论点必须遵循 MECE（相互独立、完全穷尽）",
    book: "金字塔原理",
    chapter: "归类分组·MECE",
    quote: "同一组中的思想必须具备相互独立、完全穷尽（MECE）的逻辑关系，避免重叠与遗漏。",
    appliesTo: "P4",
    falsifiedWhen: "头脑风暴发散初期",
    state: "现役",
  },
  {
    code: "R-062",
    layer: 4,
    sourceKind: "有逐字原话",
    oneLine: "启动元认知监控：把「正在情绪化反应」的自己拉出来旁观",
    book: "认知觉醒",
    chapter: "元认知",
    quote: "元认知能力就是反思自己思考过程的能力，它能让你在冲动发生前主动觉察并踩下刹车。",
    appliesTo: "S1",
    falsifiedWhen: "处于急性生理紧急状态（优先走医疗熔断卡）",
    state: "现役",
  },
  // Layer 0: R-063..R-064 (Flow rules)
  {
    code: "R-063",
    layer: 0,
    sourceKind: "无原话·流程规则",
    oneLine: "先分辨当前卡住是「状态问题」还是「能力问题」，状态差时不准自我否定或做大决定",
    book: null,
    chapter: "Layer 0 流程规则·状态分辨",
    quote: null,
    appliesTo: "S1",
    falsifiedWhen: "连续睡眠正常且冷静期已满 48 小时",
    state: "现役",
  },
  {
    code: "R-064",
    layer: 0,
    sourceKind: "无原话·流程规则",
    oneLine: "低谷执行协议：精力跌破底线时自动降级为机械最小动作，先保底座再谈扩张",
    book: null,
    chapter: "Layer 0 流程规则·低谷协议",
    quote: null,
    appliesTo: "S1、S2",
    falsifiedWhen: "精力与睡眠恢复至正常基线",
    state: "现役",
  },
  // Layer 5: R-065..R-069 (System Validation Gates)
  {
    code: "R-065",
    layer: 5,
    sourceKind: "无原话·流程规则",
    oneLine: "Tier 2+ 必须有 ≥2 条逐字原话（≥15字）；核验失败降级为推断并声明「本回答无逐字原话，属推断」",
    book: null,
    chapter: "Layer 5 系统校验门·R-065",
    quote: null,
    appliesTo: "元/全类",
    falsifiedWhen: "Tier 1 轻决策可放宽至 ≥1 条原话",
    state: "现役",
  },
  {
    code: "R-066",
    layer: 5,
    sourceKind: "无原话·流程规则",
    oneLine: "未知变量必须 ≥3 项，且每项必须给出明确正反翻转方向（If A / If B）",
    book: null,
    chapter: "Layer 5 系统校验门·R-066",
    quote: null,
    appliesTo: "元/全类",
    falsifiedWhen: "T7 禁令拒绝卡直接终止推演",
    state: "现役",
  },
  {
    code: "R-067",
    layer: 5,
    sourceKind: "无原话·流程规则",
    oneLine: "单次最多引用 2 个概念，且每个概念必须绑定可观测变量（禁止空洞术语堆砌）",
    book: null,
    chapter: "Layer 5 系统校验门·R-067",
    quote: null,
    appliesTo: "元/全类",
    falsifiedWhen: "无例外",
    state: "现役",
  },
  {
    code: "R-068",
    layer: 5,
    sourceKind: "无原话·流程规则",
    oneLine: "必须写出 1–3 条 72 小时内可观测的证伪信号，防止事后合理化",
    book: null,
    chapter: "Layer 5 系统校验门·R-068",
    quote: null,
    appliesTo: "元/全类",
    falsifiedWhen: "长期不可逆决定需同步延长并设阶段检查点",
    state: "现役",
  },
  {
    code: "R-069",
    layer: 5,
    sourceKind: "无原话·流程规则",
    oneLine: "输出必须严格遵循 10 段式结构顺序（含顶部 R/E/F 门与前置暂停卡）",
    book: null,
    chapter: "Layer 5 系统校验门·R-069",
    quote: null,
    appliesTo: "元/全类",
    falsifiedWhen: "T7 禁令拒绝卡直接输出拒绝声明",
    state: "现役",
  },
];

const TRIGGER_BOOK_UNLOCK_CONDITIONS = {
  君主论: "权力明显不对称，且我没有退出选项（不得突破法律、授权与既有承诺）",
  权力48法则: "需要具体策略手段，且关系属于一次性或高博弈对抗（不得欺诈违约）",
  黑天鹅: "可比样本严重不足，但极端尾部后果不可承受",
  财务诡计: "需要核验某家公司财报真实性、应收账款与现金流背离",
};

function normalizeBook(book) {
  if (!book) return null;
  const b = book.trim();
  if (b === "思考，快与慢" || b === "思考快与慢") return "思考快与慢";
  return b;
}

function mapStateToRuleStatus(state) {
  if (state === "现役") return "已验证有效";
  if (state === "备选") return "试运行";
  if (state === "候选") return "推的";
  return "待验证";
}

function parseRawRule(line) {
  const parts = line.split("|").map((s) => s.trim());
  const firstMatch = parts[0].match(/^(R-\d{3})\s+(.+)$/);
  if (!firstMatch) throw new Error(`Cannot parse: ${line}`);

  const code = firstMatch[1];
  const oneLine = firstMatch[2].trim();
  const sourceRaw = parts[1].replace(/^出处：/, "").trim();
  const [bookRaw, ...chapParts] = sourceRaw.split("·");
  const book = normalizeBook(bookRaw);
  const chapter = chapParts.join("·").trim() || null;

  const quoteRaw = parts[2].replace(/^原话：/, "").trim();
  let quote = null;
  if (!quoteRaw.startsWith("无原话")) {
    quote = quoteRaw.replace(/^「/, "").replace(/」$/, "").trim();
  }

  const appliesTo = parts[3].replace(/^适用：/, "").trim();
  const falsifiedWhen = parts[4].replace(/^失效：/, "").trim();
  const state = parts[5].replace(/^状态：/, "").trim();

  // Source Type rule per V1.1.3 Section 3
  let sourceKind = "有逐字原话";
  if (code === "R-004") {
    sourceKind = "有出处但书未获取";
  }

  const unlockCondition = book ? TRIGGER_BOOK_UNLOCK_CONDITIONS[book] ?? null : null;
  const triggerOnly = unlockCondition ? 1 : 0;

  return {
    id: `seed-${code.toLowerCase()}`,
    code,
    layer: 4,
    sourceKind,
    title: `${code} ${oneLine}`,
    oneLine,
    body: `${oneLine}（适用：${appliesTo}；失效条件：${falsifiedWhen}）`,
    sourceType: "system",
    ruleStatus: code === "R-004" ? "待验证" : mapStateToRuleStatus(state),
    state,
    book,
    chapter,
    quote: code === "R-004" ? null : quote,
    appliesTo,
    falsifiedWhen,
    triggerCondition: `适用：${appliesTo} | 失效：${falsifiedWhen}`,
    triggerOnly,
    unlockCondition,
    confidence: state === "现役" ? 0.95 : state === "备选" ? 0.85 : 0.72,
  };
}

const db = new DatabaseSync(DB_PATH);

// Ensure schema columns
const cols = db.prepare("PRAGMA table_info(rules)").all().map((c) => c.name);
const needed = [
  ["code", "TEXT"],
  ["layer", "INTEGER NOT NULL DEFAULT 4"],
  ["source_kind", "TEXT NOT NULL DEFAULT '有逐字原话'"],
  ["one_line", "TEXT"],
  ["state", "TEXT NOT NULL DEFAULT '现役'"],
  ["chapter", "TEXT"],
  ["applies_to", "TEXT"],
  ["falsified_when", "TEXT"],
  ["trigger_only", "INTEGER NOT NULL DEFAULT 0"],
  ["unlock_condition", "TEXT"],
];
for (const [c, d] of needed) {
  if (!cols.includes(c)) db.exec(`ALTER TABLE rules ADD COLUMN ${c} ${d}`);
}

const now = new Date().toISOString();

db.exec("BEGIN TRANSACTION;");
// Remove legacy synthetic sys-rule-* rows so only the 5 canonical blocks (R-001..R-069) exist
db.exec("DELETE FROM rules WHERE source_type = 'system'");

const insert = db.prepare(`
  INSERT INTO rules (
    id, code, layer, source_kind, title, one_line, body, source_type, rule_status, state,
    book_ref, chapter, verbatim_quote, applies_to, falsified_when,
    trigger_condition, trigger_only, unlock_condition, confidence, case_id, created_at
  )
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
`);

const allCanonical = [
  ...RAW_R001_TO_R052.map(parseRawRule),
  ...REMAINING_CANONICAL_RULES.map((r) => {
    const book = normalizeBook(r.book);
    const unlockCondition = book ? TRIGGER_BOOK_UNLOCK_CONDITIONS[book] ?? null : null;
    return {
      id: `seed-${r.code.toLowerCase()}`,
      code: r.code,
      layer: r.layer,
      sourceKind: r.sourceKind,
      title: `${r.code} ${r.oneLine}`,
      oneLine: r.oneLine,
      body: `${r.oneLine}（适用：${r.appliesTo}；失效条件：${r.falsifiedWhen}）`,
      sourceType: "system",
      ruleStatus: mapStateToRuleStatus(r.state),
      state: r.state,
      book,
      chapter: r.chapter,
      quote: r.quote,
      appliesTo: r.appliesTo,
      falsifiedWhen: r.falsifiedWhen,
      triggerCondition: `适用：${r.appliesTo} | 失效：${r.falsifiedWhen}`,
      triggerOnly: unlockCondition ? 1 : 0,
      unlockCondition,
      confidence: r.state === "现役" ? 0.95 : 0.85,
    };
  }),
];

for (const r of allCanonical) {
  insert.run(
    r.id,
    r.code,
    r.layer,
    r.sourceKind,
    r.title,
    r.oneLine,
    r.body,
    r.sourceType,
    r.ruleStatus,
    r.state,
    r.book,
    r.chapter,
    r.quote,
    r.appliesTo,
    r.falsifiedWhen,
    r.triggerCondition,
    r.triggerOnly,
    r.unlockCondition,
    r.confidence,
    now
  );
}
db.exec("COMMIT;");

const countsByLayer = db
  .prepare("SELECT layer, COUNT(*) as cnt FROM rules GROUP BY layer ORDER BY layer")
  .all();
const countsBySource = db
  .prepare("SELECT source_kind, COUNT(*) as cnt FROM rules GROUP BY source_kind")
  .all();
const distinctBooks = db
  .prepare("SELECT DISTINCT book_ref FROM rules WHERE source_kind = '有逐字原话' AND book_ref IS NOT NULL")
  .all()
  .map((r) => r.book_ref);

console.log("Seeded canonical rules:", allCanonical.length);
console.log("By Layer:", countsByLayer);
console.log("By SourceKind:", countsBySource);
console.log("Verbatim Books (" + distinctBooks.length + "):", distinctBooks.join(", "));
