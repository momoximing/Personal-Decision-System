import { z } from "zod";

export type TabId = "chat" | "rules" | "ledger" | "settings";

export type AuditState =
  | "INTAKE"
  | "CLARIFY"
  | "DEBATE"
  | "SYNTHESIS"
  | "REFINEMENT";

export type LlmProvider = "deepseek" | "claude" | "gemini" | "local-auditor";

export type RuleStatus =
  | "待验证"
  | "推的"
  | "试运行"
  | "原著已溯源"
  | "已验证有效" // 旧值，仅兼容历史账本；展示时按「原著已溯源」处理
  | "已证伪待修";

export type RuleSourceKind =
  | "有逐字原话"
  | "无原话·流程规则"
  | "有出处但书未获取";

export type QualityRating = "good" | "bad" | null;

export const CitationSchema = z.object({
  book: z.string().min(1),
  chapter: z.string().min(1),
  quote: z.string().min(15, "Verbatim quote must be at least 15 characters"),
  means_here: z.string().min(1),
});

export const UnknownFactorSchema = z.object({
  item: z.string().min(1),
  if_a: z.string().min(1),
  if_b: z.string().min(1),
});

export const ConceptBindingSchema = z.object({
  name: z.string().min(1),
  observable_var: z.string().min(1),
});

export const RefGateSchema = z.object({
  R: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  E: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  F: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  r_reason: z.string().min(1),
  e_reason: z.string().min(1),
  f_reason: z.string().min(1),
});

export const ConfusionHintSchema = z.object({
  pair: z.string().min(1),
  hint: z.string().min(1),
});

export const ConclusionCardSchema = z.object({
  ref_gate: RefGateSchema,
  classification: z.object({
    primary: z.string().min(1),
    secondary: z.array(z.string()),
    execution_order: z.array(z.string().min(1)).min(1),
    confusion_pair: ConfusionHintSchema.optional(),
  }),
  tier: z.object({
    level: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
    door: z.enum(["Type1", "Type2"]),
    arousal: z.enum(["cold", "warm", "hot"]),
  }),
  pause_triggered: z.boolean().default(false),
  citation_mode: z.enum(["verbatim", "inferential"]).default("verbatim"),
  citations: z.array(CitationSchema),
  concepts: z.array(ConceptBindingSchema).max(2),
  unknowns: z.array(UnknownFactorSchema),
  counter_argument: z.string().min(1),
  conclusion: z.string().min(1),
  action: z.object({
    what: z.string().min(1),
    when: z.string().min(1),
    how: z.string().min(1),
  }),
  exit_line: z.string().min(1),
  externalities: z.object({
    benefit: z.string().min(1),
    cost_bearer: z.string().min(1),
  }),
  falsification: z.array(z.string().min(1)).min(1).max(3),
  validation_gates: z
    .object({
      r065_passed: z.boolean(),
      r066_passed: z.boolean(),
      r067_passed: z.boolean(),
      r068_passed: z.boolean(),
      r069_passed: z.boolean(),
    })
    .optional(),
  refusal: z
    .object({
      triggered: z.boolean(),
      red_line_type: z.string(),
      reason: z.string(),
    })
    .optional(),
});

export type ConclusionCard = z.infer<typeof ConclusionCardSchema>;
export type RefGate = z.infer<typeof RefGateSchema>;

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  state: AuditState;
  createdAt: string;
  card?: ConclusionCard;
  updatedFields?: string[];
  citationsUsed?: Array<{
    book: string;
    chapter: string;
    quote: string;
  }>;
  injectedCaseId?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  auditState: AuditState;
  messages: ChatMessage[];
  currentCard: ConclusionCard | null;
  createdAt: string;
  updatedAt: string;
}

export interface DecisionCase {
  id: string;
  title: string;
  summary: string;
  status: "active" | "finalized" | "reviewed" | "refused";
  card: ConclusionCard;
  transcript: ChatMessage[];
  processQuality: QualityRating;
  outcomeQuality: QualityRating;
  createdAt: string;
  updatedAt: string;
  reviewDueAt: string;
  reviewedAt: string | null;
}

export interface DecisionRule {
  id: string;
  code: string | null;
  layer: 0 | 4 | 5;
  sourceKind: RuleSourceKind;
  title: string;
  oneLine: string;
  body: string;
  sourceType: "system" | "hermes";
  ruleStatus: RuleStatus;
  state: string;
  bookRef: string | null;
  chapter: string | null;
  verbatimQuote: string | null;
  appliesTo: string;
  falsifiedWhen: string;
  triggerCondition: string;
  triggerOnly: boolean;
  unlockCondition: string | null;
  confidence: number;
  caseId: string | null;
  createdAt: string;
}

export interface BlindSpotProfile {
  id: string;
  patternName: string;
  description: string;
  occurrences: number;
  lastSeenAt: string;
}

export interface AppSettings {
  activeProvider: LlmProvider;
  deepseekApiKey: string;
  deepseekEndpoint: string;
  deepseekModel: string;
  claudeApiKey: string;
  claudeEndpoint: string;
  claudeModel: string;
  geminiApiKey: string;
  geminiEndpoint: string;
  geminiModel: string;
  mcpEndpoint: string;
  bookDirectory: string;
}

export interface BookIndexStats {
  bookCount: number;
  chunkCount: number;
  activeExtractedBooks: number;
  totalCorpusBooks: number;
  unextractedBooks: number;
  /** 书单里提到、但本地库内没有的书（例如 R-004《超预测》） */
  missingBooks?: string[];
  books: Array<{
    id: string;
    title: string;
    filePath: string;
    chunkCount: number;
    indexedAt: string;
  }>;
  lastIndexedAt: string | null;
  directory: string;
  csvPath?: string;
}
