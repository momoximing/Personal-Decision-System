import type { RuleSourceKind } from "./types";

export interface CategoryGroup {
  id: string;
  label: string;
  group: "standard" | "crosscutting";
  ruleNumbers: string[];
}

/**
 * Exact 14 Standard Classes + 2 Cross-Cutting Gates (never mixed).
 */
export const RULE_CATEGORIES: CategoryGroup[] = [
  // 14 Standard Classes
  { id: "T1", label: "T1 定向", group: "standard", ruleNumbers: ["006", "028", "053", "054"] },
  { id: "T2", label: "T2 验真", group: "standard", ruleNumbers: ["004", "007", "009", "010", "018", "019", "020", "024", "025", "048", "057"] },
  { id: "T3", label: "T3 诊断", group: "standard", ruleNumbers: ["005", "006", "010", "050", "059"] },
  { id: "T4", label: "T4 造选项", group: "standard", ruleNumbers: ["011", "012", "021", "023", "060"] },
  { id: "T5", label: "T5 取舍", group: "standard", ruleNumbers: ["003", "008", "025", "047", "048", "055", "056"] },
  { id: "T6", label: "T6 排期", group: "standard", ruleNumbers: ["029", "034", "035", "049", "050"] },
  { id: "T7", label: "T7 执行验收", group: "standard", ruleNumbers: ["005", "027", "030", "033", "035", "055"] },
  { id: "P1", label: "P1 识人", group: "standard", ruleNumbers: ["013", "014", "015", "016", "020", "056", "057", "058"] },
  { id: "P2", label: "P2 开口谈判", group: "standard", ruleNumbers: ["001", "002", "012", "014", "017", "032", "033", "037", "038"] },
  { id: "P3", label: "P3 冲突修复", group: "standard", ruleNumbers: ["002", "015", "017", "032", "037", "038", "051", "052"] },
  { id: "P4", label: "P4 表达呈现", group: "standard", ruleNumbers: ["036", "039", "040", "041", "061"] },
  { id: "S1", label: "S1 状态", group: "standard", ruleNumbers: ["029", "042", "043", "044", "062", "063", "064"] },
  { id: "S2", label: "S2 学习能力", group: "standard", ruleNumbers: ["026", "027", "030", "031", "043", "064"] },
  { id: "S3", label: "S3 价值方向", group: "standard", ruleNumbers: ["022", "023", "045", "046", "054"] },

  // 2 Cross-Cutting Gates (kept separate from the 14 standard classes)
  { id: "EXT", label: "外部性闸门", group: "crosscutting", ruleNumbers: ["013", "020", "021"] },
  { id: "META", label: "元/全类", group: "crosscutting", ruleNumbers: ["065", "066", "067", "068", "069"] },
];

export const RULE_SOURCE_TYPES: RuleSourceKind[] = [
  "有逐字原话",
  "无原话·流程规则",
  "有出处但书未获取",
];

/**
 * Only Layers 0, 4, and 5 store rule IDs across 5 strict contiguous blocks.
 * Layers 1, 2, 3, 6, 7, 8, 9 contain ZERO rule IDs (they only invoke rules).
 */
export function resolveRuleLayer(code: string | null): 0 | 4 | 5 {
  if (!code) return 4;
  const m = code.match(/^R-(\d{3})$/);
  if (!m) return 4;
  const n = Number(m[1]);
  if (n === 55 || n === 63 || n === 64) return 0;
  if (n >= 65 && n <= 69) return 5;
  return 4;
}

export const TRIGGER_BOOK_UNLOCK_CONDITIONS: Record<string, string> = {
  君主论: "权力明显不对称，且我没有退出选项（不得突破法律、授权与既有承诺）",
  权力48法则: "需要具体策略手段，且关系属于一次性或高博弈对抗（不得欺诈违约）",
  黑天鹅: "可比样本严重不足，但极端尾部后果不可承受",
  财务诡计: "需要核验某家公司财报真实性、应收账款与现金流背离",
};

export const HONEST_LIBRARY_CORPUS_SUMMARY =
  "47 本书里，19 本已经提炼出规则，27 本还没提炼。";

export const ACTIVE_EXTRACTED_BOOK_COUNT = 19;
export const TOTAL_LIBRARY_BOOK_COUNT = 47;

export function normalizeBookTitle(book: string | null): string | null {
  if (!book) return null;
  const trimmed = book.trim();
  if (trimmed === "思考，快与慢" || trimmed === "思考快与慢") {
    return "思考快与慢";
  }
  return trimmed;
}
