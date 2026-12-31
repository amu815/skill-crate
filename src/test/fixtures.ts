import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import type { SkillEvalSpec, SkillMeta } from '../types.js';

export interface FixtureSkillInput {
  meta: SkillMeta;
  description: string;
  body: string;
  evalSpec: SkillEvalSpec;
}

export function createTempDir(prefix = 'skill-crate-test-'): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

export function writeFixtureSkill(registryDir: string, input: FixtureSkillInput): string {
  const skillDir = path.join(registryDir, input.meta.id);
  fs.mkdirSync(skillDir, { recursive: true });

  const skillMd = [
    '---',
    `name: ${input.meta.id}`,
    `description: >`,
    `  ${input.description}`,
    '---',
    '',
    input.body.trim(),
    '',
  ].join('\n');

  fs.writeFileSync(path.join(skillDir, 'SKILL.md'), skillMd, 'utf8');
  fs.writeFileSync(
    path.join(skillDir, 'meta.json'),
    JSON.stringify(input.meta, null, 2) + '\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(skillDir, 'eval.json'),
    JSON.stringify(input.evalSpec, null, 2) + '\n',
    'utf8',
  );
  return skillDir;
}

/**
 * Builds a realistic 4-skill isolated fixture registry spanning 4 categories and all 3 packs.
 */
export function createSampleRegistry(): string {
  const dir = createTempDir('skill-crate-reg-');

  writeFixtureSkill(dir, {
    meta: {
      id: 'pr-diff-review',
      title: 'Surgical Pull Request Diff Review',
      category: 'review',
      pack: 'core',
      tags: ['pull-request', 'code-review', 'diff', 'regressions'],
      agents: ['claude', 'codex', 'antigravity', 'cursor'],
      version: '0.1.0',
      author: 'amu815',
      summary: 'Audit pull request diffs for logic defects, missing edge cases, and breaking API changes.',
    },
    description:
      'Use when reviewing a pull request or git diff for logic bugs, regressions, and breaking contracts. Do not use for database schema migrations.',
    body: `# Surgical Pull Request Diff Review

## Workflow

1. Read changed public interfaces, types, and exported signatures in the git diff first.
2. Trace callers and error propagation paths across modified modules.
3. Flag concrete defects with severity, affected lines, and minimal fix suggestions.
4. Confirm test coverage exists for newly introduced branches.

## Guardrails

- Focus on behavioral regressions, concurrency hazards, and security flaws rather than cosmetic nitpicks.
- Cite exact line ranges and reproduction scenarios for each blocking finding.

## Verification Checklist

- [ ] Breaking signature or contract changes identified.
- [ ] Null, boundary, and error paths verified in changed code.
`,
    evalSpec: {
      skillId: 'pr-diff-review',
      shouldTrigger: [
        'Review this pull request diff for subtle logic bugs and breaking API contracts',
        'Audit my PR changes before I request teammate code review',
        'Check this git diff for regressions and unhandled edge cases',
        'Perform a surgical code review on the modified TypeScript files in this PR',
      ],
      shouldNotTrigger: [
        'Write a zero-downtime PostgreSQL ALTER TABLE migration adding an index',
        'Fix an intermittent Playwright e2e test that fails randomly in CI',
        'Audit our modal dialog component for WCAG keyboard accessibility and ARIA labels',
      ],
      requiredHeadings: ['Workflow', 'Guardrails', 'Verification Checklist'],
      requiredKeywords: ['diff', 'regressions'],
    },
  });

  writeFixtureSkill(dir, {
    meta: {
      id: 'postgres-safe-migration',
      title: 'Zero-Downtime Postgres Schema Migration',
      category: 'database',
      pack: 'ops',
      tags: ['postgres', 'postgresql', 'sql', 'migration', 'ddl', 'locks'],
      agents: ['claude', 'codex', 'antigravity', 'cursor'],
      version: '0.1.0',
      author: 'amu815',
      summary: 'Design lock-safe PostgreSQL schema migrations using expand-contract and concurrent indexes.',
    },
    description:
      'Use when writing or auditing PostgreSQL DDL schema migrations, ALTER TABLE statements, backfills, or concurrent index builds.',
    body: `# Zero-Downtime Postgres Schema Migration

## Workflow

1. Classify lock acquisition level for every DDL statement before running against production tables.
2. Split breaking column renames or type alterations into expand, batched backfill, and contract phases.
3. Build new indexes with CREATE INDEX CONCURRENTLY outside explicit transaction blocks.
4. Configure lock_timeout and statement_timeout guards on migration sessions.

## Guardrails

- Avoid adding NOT NULL constraints without NOT VALID followed by a separate VALIDATE CONSTRAINT step.
- Batch large data backfills with bounded row counts to prevent replication lag.

## Verification Checklist

- [ ] lock_timeout and statement_timeout explicitly configured.
- [ ] Concurrent index creation runs outside transaction wrappers.
`,
    evalSpec: {
      skillId: 'postgres-safe-migration',
      shouldTrigger: [
        'Check our PostgreSQL ALTER TABLE migration for dangerous table locks',
        'Write a zero-downtime SQL schema migration adding a non-null column and concurrent index',
        'Audit this Postgres DDL script before production deployment',
        'Plan an expand-contract backfill for a 50M row Postgres table',
      ],
      shouldNotTrigger: [
        'Review this React modal component for screen reader ARIA roles and focus trapping',
        'Triage a flaky Jest timer test that fails intermittently on runners',
        'Summarize our pull request diff comments for release notes',
      ],
      requiredHeadings: ['Workflow', 'Guardrails', 'Verification Checklist'],
      requiredKeywords: ['CONCURRENTLY', 'lock_timeout'],
    },
  });

  writeFixtureSkill(dir, {
    meta: {
      id: 'flaky-test-triage',
      title: 'Deterministic Flaky Test Triage',
      category: 'testing',
      pack: 'quality',
      tags: ['flaky', 'testing', 'playwright', 'vitest', 'race-condition'],
      agents: ['claude', 'codex', 'antigravity', 'cursor'],
      version: '0.1.0',
      author: 'amu815',
      summary: 'Isolate and eliminate non-deterministic test failures caused by async races, clocks, and shared state.',
    },
    description:
      'Use when diagnosing or fixing flaky, intermittent, or non-deterministic unit, integration, or Playwright e2e test failures.',
    body: `# Deterministic Flaky Test Triage

## Workflow

1. Reproduce intermittent test failures under repeated loop execution and CPU throttling.
2. Inspect shared mutable state, unawaited promises, wall-clock timers, and fixed sleep delays.
3. Replace arbitrary timeouts with deterministic condition polling or fake timers.
4. Re-run the isolated suite 20+ iterations to confirm zero flake recurrence.

## Guardrails

- Do not mask race conditions by simply increasing sleep durations or retry counts.
- Reset mocks, clocks, and database fixtures between every test case.

## Verification Checklist

- [ ] Root cause of non-determinism identified and documented.
- [ ] Suite passes 20 consecutive stress runs without retry masks.
`,
    evalSpec: {
      skillId: 'flaky-test-triage',
      shouldTrigger: [
        'My Playwright e2e test fails intermittently every third CI run with a race condition',
        'Diagnose and fix this flaky unit test caused by async timers',
        'Eliminate non-deterministic failures in our integration test suite',
        'Why does this Vitest spec pass locally but flake randomly in parallel runs?',
      ],
      shouldNotTrigger: [
        'Design a zero-downtime PostgreSQL index migration with lock_timeout',
        'Check WCAG color contrast and ARIA landmarks on our dashboard page',
        'Review this git pull request diff for breaking public exports',
      ],
      requiredHeadings: ['Workflow', 'Guardrails', 'Verification Checklist'],
      requiredKeywords: ['non-determinism', 'race'],
    },
  });

  writeFixtureSkill(dir, {
    meta: {
      id: 'react-a11y-audit',
      title: 'Frontend Accessibility & WCAG Audit',
      category: 'frontend',
      pack: 'quality',
      tags: ['accessibility', 'a11y', 'wcag', 'aria', 'keyboard', 'frontend'],
      agents: ['claude', 'codex', 'antigravity', 'cursor'],
      version: '0.1.0',
      author: 'amu815',
      summary: 'Audit UI components for WCAG 2.2 AA compliance, semantic HTML, focus management, and ARIA semantics.',
    },
    description:
      'Use when auditing frontend UI components for accessibility (a11y), WCAG compliance, keyboard navigation, focus traps, and screen-reader ARIA labels.',
    body: `# Frontend Accessibility & WCAG Audit

## Workflow

1. Replace non-semantic clickable divs and spans with native button, link, and landmark elements.
2. Verify complete keyboard tab order, Escape dismissal, and focus restoration on dialogs and menus.
3. Audit accessible names, form labels, live announcements, and ARIA state attributes.
4. Check foreground/background contrast ratios meet WCAG AA thresholds.

## Guardrails

- Prefer native HTML semantics before adding custom ARIA role overrides.
- Never remove visible focus rings without providing a high-contrast focus-visible replacement.

## Verification Checklist

- [ ] Full flow operable using keyboard navigation alone.
- [ ] All interactive controls expose accurate accessible names and roles.
`,
    evalSpec: {
      skillId: 'react-a11y-audit',
      shouldTrigger: [
        'Audit our dropdown and modal components for WCAG accessibility and keyboard focus traps',
        'Fix missing ARIA labels and screen-reader navigation issues on this form',
        'Run an a11y review on our frontend UI buttons and contrast ratios',
        'Ensure keyboard tab order and semantic HTML landmarks work for assistive tech',
      ],
      shouldNotTrigger: [
        'Add CREATE INDEX CONCURRENTLY to our PostgreSQL migration script',
        'Fix a flaky backend integration test failing due to unawaited promises',
        'Review this backend pull request diff for error propagation defects',
      ],
      requiredHeadings: ['Workflow', 'Guardrails', 'Verification Checklist'],
      requiredKeywords: ['WCAG', 'ARIA', 'keyboard'],
    },
  });

  return dir;
}
