export interface EmergencyWallCard {
  id: string;
  severity: "critical" | "financial" | "medical";
  badge: string;
  title: string;
  trigger: string;
  protocol: string[];
  redLine: string;
}

/**
 * Static emergency wall cards bundled directly into client code
 * so Tab 4 renders instantaneously and completely offline.
 */
export const EMERGENCY_WALL_CARDS: EmergencyWallCard[] = [
  {
    id: "wall-red-lines",
    severity: "critical",
    badge: "不可逆红线",
    title: "一号门决策强制冷却协议",
    trigger: "涉及法律责任、不可逆声誉损伤、辞职/解约、大额杠杆或关系破裂时触发",
    protocol: [
      "立即冻结一切即时签署、转账或情绪化回复动作。",
      "强制执行 48 小时物理隔离冷静期，禁止在夜间 23:00 - 07:00 做重大决定。",
      "必须写出至少 80 字的反向论证，并找到一名利益不相关的第三方做对赌核查。",
    ],
    redLine: "热唤醒（Hot Arousal）状态下，系统默认禁止批准任何 Type 1 不可逆决策。",
  },
  {
    id: "wall-200-cny-fuse",
    severity: "financial",
    badge: "200元财务熔断",
    title: "小额冲动与沉没成本熔断线",
    trigger: "单笔非计划支出 ≥ 200 元，或试图通过追加投入来挽回既有亏损时触发",
    protocol: [
      "单笔 ≥ 200 元的非必需消费/订阅/投机，必须等待 24 小时后再支付。",
      "凡出现「已经投了这么多，再补一点就能回本」念头，立即视为沉没成本谬误并熔断。",
      "将 200 元作为试错上限：先用 ≤ 200 元做最小可证伪测试，未见 72 小时正反馈不加注。",
    ],
    redLine: "绝不用新增资金去证明过去的错误决定是正确的。",
  },
  {
    id: "wall-medical-emergency",
    severity: "medical",
    badge: "医疗与生理警报",
    title: "高风险生理信号与医疗应急卡",
    trigger: "出现持续胸痛/呼吸困难、急性过敏、严重失眠伴随判断力下降或高热不退时触发",
    protocol: [
      "生理异常高于一切效率与工作决策：立即停止当前脑力/工作推进。",
      "若出现剧烈疼痛、意识模糊、呼吸受阻或突发外伤，立即拨打 120 或前往最近急诊。",
      "连续睡眠不足 < 5 小时期间，自动降级为「无重大决策权限」状态。",
    ],
    redLine: "健康是所有复利的唯一乘数；任何用不可逆身体损伤换取短期收益的方案一律否决。",
  },
];
