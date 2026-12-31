export const PACKAGE_VERSION = '0.1.0';

export const AGENT_TARGETS = ['claude', 'codex', 'antigravity', 'cursor'] as const;
export type AgentTarget = (typeof AGENT_TARGETS)[number];

export const SKILL_CATEGORIES = [
  'review',
  'testing',
  'database',
  'architecture',
  'frontend',
  'ops',
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SKILL_PACKS = ['core', 'quality', 'ops'] as const;
export type SkillPack = (typeof SKILL_PACKS)[number];

export interface SkillMeta {
  id: string;
  title: string;
  category: SkillCategory;
  pack: SkillPack;
  tags: string[];
  agents: AgentTarget[];
  version: string;
  author: string;
  summary: string;
}

export interface SkillEvalSpec {
  skillId: string;
  shouldTrigger: string[];
  shouldNotTrigger: string[];
  requiredHeadings: string[];
  requiredKeywords: string[];
}

export interface SkillFrontmatter {
  name: string;
  description: string;
  raw: string;
  extra: Record<string, string>;
}

export interface LoadedSkill {
  id: string;
  dirPath: string;
  skillFilePath: string;
  rawContent: string;
  frontmatter: SkillFrontmatter | null;
  body: string;
  headings: string[];
  meta: SkillMeta;
  evalSpec: SkillEvalSpec;
  frontmatterTokens: number;
  bodyTokens: number;
  totalTokens: number;
  sha256: string;
  metaValidationErrors: string[];
  evalValidationErrors: string[];
}

export type LintSeverity = 'error' | 'warning';
export type LintCategory = 'frontmatter' | 'budget' | 'structure' | 'security' | 'metadata';

export interface LintIssue {
  ruleId: string;
  severity: LintSeverity;
  category: LintCategory;
  message: string;
  line?: number;
  snippet?: string;
}

export interface LintReport {
  skillId: string;
  filePath: string;
  passed: boolean;
  securityPassed: boolean;
  lintScore: number;
  frontmatterTokens: number;
  bodyTokens: number;
  totalTokens: number;
  descriptionChars: number;
  errorCount: number;
  warningCount: number;
  issues: LintIssue[];
}

export interface PromptTriggerOutcome {
  prompt: string;
  expectedTrigger: boolean;
  passed: boolean;
  rank: number | null;
  score: number;
  topSkillId: string | null;
  topScore: number;
}

export interface SkillEvalResult {
  skillId: string;
  title: string;
  category: SkillCategory;
  pack: SkillPack;
  totalTokens: number;
  bodyTokens: number;
  shouldTriggerTotal: number;
  shouldTriggerHits: number;
  top1Hits: number;
  shouldNotTriggerTotal: number;
  falseTriggers: number;
  precision: number;
  recall: number;
  f1: number;
  missingHeadings: string[];
  missingKeywords: string[];
  structurePass: boolean;
  lintPassed: boolean;
  securityPassed: boolean;
  lintScore: number;
  qualityScore: number;
  passed: boolean;
  outcomes: PromptTriggerOutcome[];
}

export interface CrateEvalReport {
  version: string;
  evaluatedAt: string;
  totalSkills: number;
  passedSkills: number;
  allPassed: boolean;
  avgTokens: number;
  avgBodyTokens: number;
  securityPassRate: number;
  structurePassRate: number;
  meanPrecision: number;
  meanRecall: number;
  meanF1: number;
  meanQualityScore: number;
  results: SkillEvalResult[];
}

export interface LockEntry {
  skillId: string;
  agent: AgentTarget;
  relPath: string;
  sha256: string;
  tokens: number;
}

export interface LockFile {
  version: string;
  installedAt: string;
  entries: LockEntry[];
}

export type InstallHealthStatus = 'OK' | 'MODIFIED' | 'MISSING';

export interface InstalledEntryStatus extends LockEntry {
  absPath: string;
  status: InstallHealthStatus;
  actualSha256?: string;
}
