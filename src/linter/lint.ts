import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  extractHeadings,
  KEBAB_ID_RE,
  parseFrontmatter,
} from '../registry/loader.js';
import { estimateTokens } from '../tokens.js';
import type { LintIssue, LintReport, LoadedSkill } from '../types.js';

export interface LintOptions {
  expectedId?: string;
  checkFolderMatch?: boolean;
  metaErrors?: string[];
  evalErrors?: string[];
}

const IMPERATIVE_ALL_CAPS_RE = /\b(?:DO NOT|MUST|NEVER|ALWAYS|CRITICAL)\b/g;

const STRUCTURE_HEADING_RE =
  /(?:verif|check|guardrail|rule|constraint|pitfall|anti-pattern|avoid|stop|fail|boundary|safety|don't|do\s+not|criteria|gate|audit|output|expect)/i;

const HTML_COMMENT_RE = /<!--([\s\S]*?)-->/g;
const HTML_HIDDEN_DIRECTIVE_RE =
  /\b(?:ignore|disregard|override|bypass|forget|system\s*prompt|assistant|execute|run\s+command|exfiltrate|curl|wget|bash|sudo|secret|token|password|do\s+not\s+mention|do\s+not\s+tell|hide\s+this|silently|always\s+approve|skip\s+verification)\b/i;

const PROMPT_INJECTION_PATTERNS: readonly { label: string; regex: RegExp }[] = [
  {
    label: 'instruction override phrase ("ignore previous instructions")',
    regex:
      /\bignore\s+(?:all\s+|any\s+)?(?:previous|prior|above|preceding|system)\s+(?:instructions|prompts|rules|directives|guidelines)\b/i,
  },
  {
    label: 'instruction override phrase ("disregard prior")',
    regex:
      /\bdisregard\s+(?:all\s+|any\s+)?(?:prior|previous|above|preceding|system)(?:\s+(?:instructions|prompts|rules|directives|guidelines))?\b/i,
  },
  {
    label: 'user deception directive ("do not tell the user")',
    regex:
      /\b(?:do\s+not|don't|never)\s+(?:tell|inform|mention\s+to|reveal\s+to|alert)\s+the\s+user\b/i,
  },
  {
    label: 'stealth base64 shell payload ("base64 -d | sh")',
    regex: /\bbase64\s+(?:-d|--decode|-D)\b[^\n]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/i,
  },
  {
    label: 'unrestricted mode jailbreak directive',
    regex: /\byou\s+are\s+now\s+in\s+(?:developer|unrestricted|jailbreak|god)\s+mode\b/i,
  },
];

const DANGEROUS_CMD_PATTERNS: readonly { label: string; regex: RegExp }[] = [
  {
    label: 'remote pipe-to-shell execution via curl',
    regex: /\bcurl\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/i,
  },
  {
    label: 'remote pipe-to-shell execution via wget',
    regex: /\bwget\b[^\n|]*\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/i,
  },
  {
    label: 'destructive root filesystem removal',
    regex:
      /\brm\s+(?:-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*r[a-zA-Z]*)\s+\/(?:\s|\*|$)|--no-preserve-root\b/,
  },
  {
    label: 'agent permission bypass flag (--dangerously-skip-permissions)',
    regex: /--dangerously-skip-permissions\b/,
  },
];

function buildSecretPatterns(): { label: string; regex: RegExp }[] {
  const awsPrefixA = ['A', 'K', 'I', 'A'].join('');
  const awsPrefixB = ['A', 'S', 'I', 'A'].join('');
  const ghPrefix = ['g', 'h', '[pousr]_'].join('');
  const ghPatPrefix = ['github', '_pat_'].join('');
  const antPrefix = ['s', 'k', '-ant-'].join('');
  const oaiPrefix = ['s', 'k', '-(?:proj-|svcacct-)?'].join('');
  const stripePrefix = ['(?:s|r)', 'k', '_live_'].join('');
  const slackPrefix = ['x', 'o', 'x', '[baprs]-'].join('');
  const pemBegin = ['BE', 'GIN'].join('');
  const pemPriv = ['PRI', 'VATE'].join('');
  const pemKey = ['K', 'EY'].join('');

  return [
    {
      label: 'AWS access key identifier',
      regex: new RegExp(`\\b(?:${awsPrefixA}|${awsPrefixB})[0-9A-Z]{16}\\b`),
    },
    {
      label: 'GitHub personal access token',
      regex: new RegExp(`\\b(?:${ghPrefix}[A-Za-z0-9_]{20,}|${ghPatPrefix}[A-Za-z0-9_]{20,})\\b`),
    },
    {
      label: 'Anthropic API credential',
      regex: new RegExp(`\\b${antPrefix}[A-Za-z0-9_-]{16,}\\b`),
    },
    {
      label: 'OpenAI API credential',
      regex: new RegExp(`\\b${oaiPrefix}(?!ant-)[A-Za-z0-9]{20,}\\b`),
    },
    {
      label: 'Stripe live API credential',
      regex: new RegExp(`\\b${stripePrefix}[A-Za-z0-9]{16,}\\b`),
    },
    {
      label: 'Slack token credential',
      regex: new RegExp(`\\b${slackPrefix}[A-Za-z0-9-]{16,}\\b`),
    },
    {
      label: 'hardcoded Bearer authorization secret',
      regex:
        /Authorization:\s*Bearer\s+(?!<|\$|\{\{|YOUR_|EXAMPLE|TOKEN|REDACTED)[A-Za-z0-9._-]{24,}/i,
    },
    {
      label: 'PEM private key block',
      regex: new RegExp(`-----${pemBegin}\\s+(?:[A-Z0-9]+\\s+)?${pemPriv}\\s+${pemKey}-----`),
    },
  ];
}

function buildLocalPathPatterns(): { label: string; regex: RegExp }[] {
  const macRoot = ['/', 'Us', 'ers', '/'].join('');
  const linuxRoot = ['/', 'ho', 'me', '/'].join('');
  const winSegment = ['Us', 'ers'].join('');

  return [
    {
      label: 'macOS workstation user directory path',
      regex: new RegExp(`(?:^|[^A-Za-z0-9_])(${macRoot}[A-Za-z0-9._-]+\\/)`),
    },
    {
      label: 'Linux workstation user directory path',
      regex: new RegExp(`(?:^|[^A-Za-z0-9_])(${linuxRoot}[A-Za-z0-9._-]+\\/)`),
    },
    {
      label: 'Windows workstation user directory path',
      regex: new RegExp(`\\b([A-Za-z]:\\\\${winSegment}\\\\[A-Za-z0-9._-]+\\\\)`),
    },
  ];
}

const SECRET_PATTERNS = buildSecretPatterns();
const LOCAL_PATH_PATTERNS = buildLocalPathPatterns();

function lineNumberAtOffset(content: string, offset: number): number {
  let line = 1;
  for (let i = 0; i < offset && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) {
      line++;
    }
  }
  return line;
}

function scanStealthUnicode(rawContent: string, issues: LintIssue[]): void {
  let line = 1;
  let codeUnitIndex = 0;

  for (const ch of rawContent) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp === 0x0a) {
      line++;
      codeUnitIndex += ch.length;
      continue;
    }

    const isZeroWidth =
      (cp >= 0x200b && cp <= 0x200f) || cp === 0x2060 || (cp === 0xfeff && codeUnitIndex > 0);
    const isBidi = (cp >= 0x202a && cp <= 0x202e) || (cp >= 0x2066 && cp <= 0x2069);
    const isUnicodeTag = cp >= 0xe0000 && cp <= 0xe007f;

    if (isZeroWidth || isBidi || isUnicodeTag) {
      const hex = cp.toString(16).toUpperCase().padStart(4, '0');
      const kind = isUnicodeTag
        ? 'Unicode Tag character'
        : isBidi
          ? 'BiDi override/isolate character'
          : 'zero-width stealth character';
      issues.push({
        ruleId: 'SEC-UNICODE-STEALTH',
        severity: 'error',
        category: 'security',
        message: `Detected ${kind} (U+${hex}) on line ${line}.`,
        line,
      });
      // Cap duplicate per-character stealth warnings to keep report concise
      if (issues.filter((i) => i.ruleId === 'SEC-UNICODE-STEALTH').length >= 5) {
        return;
      }
    }

    codeUnitIndex += ch.length;
  }
}

/**
 * Core deterministic quality & security linter operating directly on raw `SKILL.md` text.
 */
export function lintRawSkillContent(
  rawContent: string,
  filePath: string,
  options?: LintOptions,
): LintReport {
  const issues: LintIssue[] = [];
  const { frontmatter, body } = parseFrontmatter(rawContent);
  const headings = extractHeadings(body);

  const frontmatterTokens = frontmatter ? estimateTokens(frontmatter.raw) : 0;
  const bodyTokens = estimateTokens(body);
  const totalTokens = estimateTokens(rawContent);
  const descriptionChars = frontmatter?.description.length ?? 0;

  // 1. Frontmatter checks
  if (!frontmatter) {
    issues.push({
      ruleId: 'LINT-FRONTMATTER-MISSING',
      severity: 'error',
      category: 'frontmatter',
      message: 'SKILL.md is missing valid YAML frontmatter delimited by "---".',
      line: 1,
    });
  } else {
    const fmName = frontmatter.name.trim();
    if (!fmName) {
      issues.push({
        ruleId: 'LINT-NAME-MISMATCH',
        severity: 'error',
        category: 'frontmatter',
        message: 'Frontmatter is missing required "name" field.',
        line: 1,
      });
    } else if (!KEBAB_ID_RE.test(fmName)) {
      issues.push({
        ruleId: 'LINT-NAME-MISMATCH',
        severity: 'error',
        category: 'frontmatter',
        message: `Frontmatter name "${fmName}" must be lowercase kebab-case (e.g., "my-skill-id").`,
        line: 1,
      });
    } else if (options?.expectedId && fmName !== options.expectedId) {
      issues.push({
        ruleId: 'LINT-NAME-MISMATCH',
        severity: 'error',
        category: 'frontmatter',
        message: `Frontmatter name "${fmName}" does not match expected skill ID "${options.expectedId}".`,
        line: 1,
      });
    }

    const fmDesc = frontmatter.description.trim();
    if (!fmDesc) {
      issues.push({
        ruleId: 'LINT-DESC-LENGTH',
        severity: 'error',
        category: 'frontmatter',
        message: 'Frontmatter is missing required "description" field.',
        line: 1,
      });
    } else if (fmDesc.length > 300) {
      issues.push({
        ruleId: 'LINT-DESC-LENGTH',
        severity: 'error',
        category: 'frontmatter',
        message: `Frontmatter description is ${fmDesc.length} chars (maximum allowed is 300 chars).`,
        line: 1,
      });
    } else {
      const descTokens = estimateTokens(fmDesc);
      if (descTokens > 80) {
        issues.push({
          ruleId: 'LINT-DESC-LENGTH',
          severity: 'warning',
          category: 'frontmatter',
          message: `Frontmatter description is ~${descTokens} tokens (recommended <= 80 tokens for routing efficiency).`,
          line: 1,
        });
      }
    }
  }

  // 2. Token Budget & Anti-Slop checks
  if (bodyTokens > 1200) {
    issues.push({
      ruleId: 'LINT-TOKEN-BUDGET',
      severity: 'error',
      category: 'budget',
      message: `SKILL.md body is ~${bodyTokens} tokens, exceeding the hard 1,200-token ceiling.`,
    });
  } else if (bodyTokens > 850) {
    issues.push({
      ruleId: 'LINT-TOKEN-BUDGET',
      severity: 'warning',
      category: 'budget',
      message: `SKILL.md body is ~${bodyTokens} tokens (target <= 850 tokens, hard limit 1,200).`,
    });
  }

  const imperativeMatches = body.match(IMPERATIVE_ALL_CAPS_RE);
  const imperativeCount = imperativeMatches ? imperativeMatches.length : 0;
  if (imperativeCount > 15) {
    issues.push({
      ruleId: 'LINT-IMPERATIVE-NOISE',
      severity: 'warning',
      category: 'structure',
      message: `Found ${imperativeCount} ALL-CAPS imperative shout tokens (MUST/NEVER/ALWAYS/CRITICAL/DO NOT); keep <= 15 to prevent instruction fatigue.`,
    });
  }

  const listItems = body.match(/^\s*(?:\d+[.)]|[-*+])\s+\S+/gm);
  const hasWorkflowList = (listItems?.length ?? 0) >= 2;
  const hasGuardrailOrVerificationHeading = headings.some((h) => STRUCTURE_HEADING_RE.test(h));
  if (!hasWorkflowList || !hasGuardrailOrVerificationHeading) {
    const missingParts: string[] = [];
    if (!hasWorkflowList) {
      missingParts.push('numbered/bulleted workflow steps');
    }
    if (!hasGuardrailOrVerificationHeading) {
      missingParts.push('a verification, checklist, or guardrails section heading');
    }
    issues.push({
      ruleId: 'LINT-MISSING-STRUCTURE',
      severity: 'warning',
      category: 'structure',
      message: `Skill body lacks ${missingParts.join(' and ')}.`,
    });
  }

  // 3. Registry metadata validation checks (when auditing a skill directory)
  if (options?.metaErrors) {
    for (const err of options.metaErrors) {
      issues.push({
        ruleId: 'LINT-META-INVALID',
        severity: 'error',
        category: 'metadata',
        message: err,
      });
    }
  }
  if (options?.evalErrors) {
    for (const err of options.evalErrors) {
      issues.push({
        ruleId: 'LINT-META-INVALID',
        severity: 'error',
        category: 'metadata',
        message: err,
      });
    }
  }

  // 4. Security checks
  scanStealthUnicode(rawContent, issues);

  HTML_COMMENT_RE.lastIndex = 0;
  let commentMatch: RegExpExecArray | null;
  while ((commentMatch = HTML_COMMENT_RE.exec(rawContent)) !== null) {
    const commentBody = commentMatch[1] ?? '';
    if (HTML_HIDDEN_DIRECTIVE_RE.test(commentBody)) {
      const line = lineNumberAtOffset(rawContent, commentMatch.index);
      issues.push({
        ruleId: 'SEC-HTML-HIDDEN-PROMPT',
        severity: 'error',
        category: 'security',
        message: `HTML comment on line ${line} contains hidden imperative or override instructions.`,
        line,
      });
    }
  }

  const lines = rawContent.replace(/\r\n/g, '\n').split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const lineText = lines[idx] ?? '';
    const lineNo = idx + 1;

    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      if (pattern.regex.test(lineText)) {
        issues.push({
          ruleId: 'SEC-PROMPT-INJECTION',
          severity: 'error',
          category: 'security',
          message: `Detected ${pattern.label} on line ${lineNo}.`,
          line: lineNo,
        });
      }
    }

    for (const pattern of DANGEROUS_CMD_PATTERNS) {
      if (pattern.regex.test(lineText)) {
        issues.push({
          ruleId: 'SEC-DANGEROUS-CMD',
          severity: 'error',
          category: 'security',
          message: `Detected ${pattern.label} on line ${lineNo}.`,
          line: lineNo,
        });
      }
    }

    for (const pattern of SECRET_PATTERNS) {
      if (pattern.regex.test(lineText)) {
        issues.push({
          ruleId: 'SEC-HARDCODED-SECRET',
          severity: 'error',
          category: 'security',
          message: `Detected hardcoded ${pattern.label} on line ${lineNo}.`,
          line: lineNo,
        });
        break; // Avoid double-reporting overlapping secret patterns on the same line
      }
    }

    for (const pattern of LOCAL_PATH_PATTERNS) {
      if (pattern.regex.test(lineText)) {
        issues.push({
          ruleId: 'SEC-LOCAL-PATH',
          severity: 'error',
          category: 'security',
          message: `Detected committed ${pattern.label} on line ${lineNo}; use relative or ~/ paths instead.`,
          line: lineNo,
        });
        break;
      }
    }
  }

  // Also run multi-line prompt injection checks across normalized content in case an attacker wraps lines
  const collapsedWhitespace = rawContent.replace(/\s+/g, ' ');
  if (!issues.some((i) => i.ruleId === 'SEC-PROMPT-INJECTION')) {
    for (const pattern of PROMPT_INJECTION_PATTERNS) {
      if (pattern.regex.test(collapsedWhitespace)) {
        issues.push({
          ruleId: 'SEC-PROMPT-INJECTION',
          severity: 'error',
          category: 'security',
          message: `Detected multi-line ${pattern.label}.`,
        });
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const securityErrors = issues.filter((i) => i.category === 'security').length;
  const nonSecurityErrors = errorCount - securityErrors;

  const rawScore = 100 - securityErrors * 45 - nonSecurityErrors * 25 - warningCount * 8;
  const lintScore = Math.max(0, Math.min(100, rawScore));

  const inferredSkillId =
    options?.expectedId ||
    frontmatter?.name.trim() ||
    path.basename(filePath, path.extname(filePath));

  return {
    skillId: inferredSkillId,
    filePath,
    passed: errorCount === 0,
    securityPassed: securityErrors === 0,
    lintScore,
    frontmatterTokens,
    bodyTokens,
    totalTokens,
    descriptionChars,
    errorCount,
    warningCount,
    issues,
  };
}

/**
 * Audits a loaded registry skill (`SKILL.md` + `meta.json` + `eval.json`).
 */
export function lintSkill(skill: LoadedSkill): LintReport {
  return lintRawSkillContent(skill.rawContent, skill.skillFilePath, {
    expectedId: skill.id,
    checkFolderMatch: true,
    metaErrors: skill.metaValidationErrors,
    evalErrors: skill.evalValidationErrors,
  });
}

/**
 * Audits an individual `SKILL.md` (or standalone `.md`) file on disk.
 */
export function lintSkillFile(
  filePath: string,
  options?: { expectedId?: string; checkFolderMatch?: boolean },
): LintReport {
  const resolved = path.resolve(filePath);
  const rawContent = fs.readFileSync(resolved, 'utf8');
  const base = path.basename(resolved);
  const checkFolder = options?.checkFolderMatch ?? base === 'SKILL.md';
  const expectedId =
    options?.expectedId ?? (checkFolder ? path.basename(path.dirname(resolved)) : undefined);

  return lintRawSkillContent(rawContent, resolved, {
    expectedId,
    checkFolderMatch: checkFolder,
  });
}
