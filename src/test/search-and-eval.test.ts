import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { evaluateCrate } from '../eval/evaluate.js';
import { loadRegistry } from '../registry/loader.js';
import { SkillSearchIndex, stemToken, tokenize } from '../search/bm25.js';
import { createSampleRegistry } from './fixtures.js';

describe('BM25 search engine & deterministic cross-skill trigger evaluator', () => {
  it('tokenizes camelCase, kebab-case, and technical compounds with accurate stemming', () => {
    const tokens = tokenize('PostgreSQL zero-downtime queryPlan migrations & debugging N+1');
    assert.ok(tokens.includes('postgres') || tokens.includes('postgresql'));
    assert.ok(tokens.includes('zero-downtime'));
    assert.ok(tokens.includes('query'));
    assert.ok(tokens.includes('plan'));
    assert.ok(tokens.includes('migration'));
    assert.ok(tokens.includes('debug'));
    assert.ok(tokens.includes('n+1'));

    assert.equal(stemToken('migrations'), stemToken('migration'));
    assert.equal(stemToken('reviewing'), stemToken('reviewed'));
    assert.equal(stemToken('postgres'), 'postgres');
  });

  it('ranks domain queries accurately and respects negative routing clauses', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const skills = loadRegistry(regDir);
    const index = new SkillSearchIndex(skills);

    const dbHits = index.search('Postgres ALTER TABLE concurrent index lock');
    assert.equal(dbHits[0]?.skill.id, 'postgres-safe-migration');

    const a11yHits = index.search('a11y keyboard focus trap and ARIA roles');
    assert.equal(a11yHits[0]?.skill.id, 'react-a11y-audit');

    const flakyHits = index.search('intermittent Playwright test failure in CI');
    assert.equal(flakyHits[0]?.skill.id, 'flaky-test-triage');

    const prHits = index.search('PR diff code review for regressions');
    assert.equal(prHits[0]?.skill.id, 'pr-diff-review');

    // Category filter restricts results
    const filtered = index.search('review audit', { category: 'frontend' });
    assert.ok(filtered.every((h) => h.skill.meta.category === 'frontend'));
  });

  it('achieves 100% precision, recall, and F1 on well-separated crate skills', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const skills = loadRegistry(regDir);
    const report = evaluateCrate(skills);

    assert.equal(report.totalSkills, 4);
    assert.equal(report.passedSkills, 4);
    assert.equal(report.allPassed, true);
    assert.equal(report.securityPassRate, 1);
    assert.equal(report.structurePassRate, 1);
    assert.equal(report.meanPrecision, 1);
    assert.equal(report.meanRecall, 1);
    assert.equal(report.meanF1, 1);
    assert.ok(report.meanQualityScore >= 95);

    // Single-skill filter still evaluates against the full crate index
    const single = evaluateCrate(skills, 'postgres-safe-migration');
    assert.equal(single.totalSkills, 1);
    assert.equal(single.results[0]?.skillId, 'postgres-safe-migration');
    assert.equal(single.results[0]?.f1, 1);

    assert.throws(() => evaluateCrate(skills, 'unknown-id'), /not found/);
  });

  it('flags missing requiredHeadings and requiredKeywords in structurePass', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const targetMd = path.join(regDir, 'postgres-safe-migration', 'SKILL.md');
    const stripped = fs
      .readFileSync(targetMd, 'utf8')
      .replace('## Guardrails', '## Notes')
      .replace(/lock_timeout/g, 'timeout_setting');
    fs.writeFileSync(targetMd, stripped, 'utf8');

    const skills = loadRegistry(regDir);
    const report = evaluateCrate(skills, 'postgres-safe-migration');
    const res = report.results[0];
    assert.ok(res);
    assert.equal(res.structurePass, false);
    assert.deepEqual(res.missingHeadings, ['Guardrails']);
    assert.deepEqual(res.missingKeywords, ['lock_timeout']);
    assert.equal(res.passed, false);
  });
});
