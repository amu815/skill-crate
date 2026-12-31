import * as fs from 'node:fs';
import * as path from 'node:path';
import { assertSafeContainedPath } from '../installer/install.js';
import { isValidSkillId, resolveDefaultRegistryDir } from '../registry/loader.js';
import type { SkillEvalSpec, SkillMeta } from '../types.js';

export interface ScaffoldResult {
  skillId: string;
  skillDir: string;
  filesCreated: string[];
}

function toTitleCase(kebabId: string): string {
  return kebabId
    .split('-')
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

/**
 * Scaffolds a brand-new skill directory (`SKILL.md`, `meta.json`, `eval.json`)
 * that immediately passes `skill-crate lint` and `skill-crate eval`.
 */
export function scaffoldNewSkill(skillId: string, registryDir?: string): ScaffoldResult {
  const trimmedId = skillId.trim();
  if (!isValidSkillId(trimmedId)) {
    throw new Error(
      `Invalid skill ID "${skillId}". Use lowercase kebab-case (2-64 chars, letters/digits separated by single hyphens).`,
    );
  }

  const targetRegistry = path.resolve(registryDir ?? resolveDefaultRegistryDir());
  if (!fs.existsSync(targetRegistry)) {
    fs.mkdirSync(targetRegistry, { recursive: true });
  }
  const canonicalRegistry = fs.realpathSync(targetRegistry);
  const skillDir = assertSafeContainedPath(
    canonicalRegistry,
    path.join(canonicalRegistry, trimmedId),
  );

  if (fs.existsSync(skillDir)) {
    throw new Error(`Skill directory already exists: ${skillDir}`);
  }

  const title = toTitleCase(trimmedId);
  const parts = trimmedId.split('-').filter((p) => p.length >= 2);
  const tags = Array.from(new Set([trimmedId, ...parts])).slice(0, 6);
  const primaryPhrase = parts.join(' ');

  const skillMdContent = [
    '---',
    `name: ${trimmedId}`,
    `description: >`,
    `  Use when designing, reviewing, or troubleshooting ${primaryPhrase} workflows`,
    `  that require deterministic steps and explicit verification checks.`,
    '---',
    '',
    `# ${title}`,
    '',
    '## When to Use',
    '',
    `- Tasks involving ${primaryPhrase} changes, reviews, or operational debugging.`,
    '- Situations where repeatable verification criteria prevent silent regressions.',
    '',
    '## Workflow',
    '',
    `1. Inspect current ${primaryPhrase} inputs, constraints, and failure modes before editing.`,
    '2. Isolate the smallest reproducible test case or verification target.',
    '3. Apply focused, minimal changes that preserve existing public contracts.',
    '4. Run deterministic checks and record concrete evidence of completion.',
    '',
    '## Guardrails',
    '',
    '- Prefer incremental, reversible edits over broad unverified rewrites.',
    '- Surface explicit failure conditions when prerequisites or invariants are violated.',
    '- Keep outputs concise and grounded in observed diagnostics.',
    '',
    '## Verification Checklist',
    '',
    `- [ ] Core ${primaryPhrase} behavior verified against expected inputs and edge cases.`,
    '- [ ] Error paths and rollback assumptions checked.',
    '- [ ] Automated tests and type checks pass with zero regressions.',
    '',
  ].join('\n');

  const meta: SkillMeta = {
    id: trimmedId,
    title,
    category: 'architecture',
    pack: 'core',
    tags,
    agents: ['claude', 'codex', 'antigravity', 'cursor'],
    version: '0.1.0',
    author: 'amu815',
    summary: `Structured engineering workflow and verification checklist for ${primaryPhrase}.`,
  };

  const evalSpec: SkillEvalSpec = {
    skillId: trimmedId,
    shouldTrigger: [
      `Review our ${primaryPhrase} workflow and verify edge cases`,
      `Help me troubleshoot a ${primaryPhrase} regression safely`,
      `Apply structured ${primaryPhrase} guardrails before shipping this change`,
      `Design a repeatable ${primaryPhrase} verification checklist`,
    ],
    shouldNotTrigger: [
      'Write a haiku about autumn leaves in the mountains',
      'Translate this marketing newsletter paragraph into French',
      'Calculate compound mortgage amortization over thirty years',
    ],
    requiredHeadings: ['Workflow', 'Guardrails', 'Verification Checklist'],
    requiredKeywords: [parts[0] ?? trimmedId, 'verification'],
  };

  fs.mkdirSync(skillDir, { recursive: true });

  const skillFilePath = path.join(skillDir, 'SKILL.md');
  const metaFilePath = path.join(skillDir, 'meta.json');
  const evalFilePath = path.join(skillDir, 'eval.json');

  fs.writeFileSync(skillFilePath, skillMdContent, 'utf8');
  fs.writeFileSync(metaFilePath, JSON.stringify(meta, null, 2) + '\n', 'utf8');
  fs.writeFileSync(evalFilePath, JSON.stringify(evalSpec, null, 2) + '\n', 'utf8');

  return {
    skillId: trimmedId,
    skillDir,
    filesCreated: [skillFilePath, metaFilePath, evalFilePath],
  };
}
