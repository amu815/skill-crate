import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { describe, it } from 'node:test';
import {
  extractHeadings,
  isValidSkillId,
  loadRegistry,
  parseFrontmatter,
  resolveSkillSelectors,
} from '../registry/loader.js';
import { estimateTokens, sha256Hex } from '../tokens.js';
import { createSampleRegistry } from './fixtures.js';

describe('tokens & sha256', () => {
  it('estimates BPE tokens deterministically across empty, prose, code, and CJK text', () => {
    assert.equal(estimateTokens(''), 0);
    assert.equal(estimateTokens('   \n\t  '), 0);
    assert.equal(estimateTokens('hello'), 1);

    const prose =
      'Use when reviewing pull requests or git diffs for behavioral regressions and edge cases.';
    const proseTokens = estimateTokens(prose);
    assert.ok(proseTokens >= 12 && proseTokens <= 25, `unexpected token count ${proseTokens}`);

    const cjk = 'データベースのマイグレーション検証';
    assert.ok(estimateTokens(cjk) >= 15);
  });

  it('computes lowercase 64-char SHA-256 hex digests', () => {
    const digest = sha256Hex('skill-crate-deterministic-payload');
    assert.match(digest, /^[0-9a-f]{64}$/);
    assert.equal(digest, sha256Hex(Buffer.from('skill-crate-deterministic-payload', 'utf8')));
  });
});

describe('frontmatter & heading parser', () => {
  it('parses plain, quoted, folded (>), literal (|), and continuation YAML frontmatter', () => {
    const folded = parseFrontmatter(
      [
        '---',
        'name: sample-skill',
        'description: >-',
        '  Use when auditing distributed transactions',
        '  and idempotency keys across microservices.',
        'license: "MIT"',
        '---',
        '# Title',
        'Body text',
      ].join('\n'),
    );

    assert.ok(folded.frontmatter);
    assert.equal(folded.frontmatter.name, 'sample-skill');
    assert.equal(
      folded.frontmatter.description,
      'Use when auditing distributed transactions and idempotency keys across microservices.',
    );
    assert.equal(folded.frontmatter.extra['license'], 'MIT');
    assert.equal(folded.body, '# Title\nBody text');

    const literal = parseFrontmatter(
      ['---', 'name: "quoted-name"', 'description: |', '  Line one', '  Line two', '---', 'Body'].join(
        '\n',
      ),
    );
    assert.equal(literal.frontmatter?.name, 'quoted-name');
    assert.equal(literal.frontmatter?.description, 'Line one\nLine two');

    const missing = parseFrontmatter('# No frontmatter here\nJust markdown.');
    assert.equal(missing.frontmatter, null);
  });

  it('extracts Markdown headings while ignoring bash comments inside code fences', () => {
    const md = [
      '# Main Skill',
      '## Workflow',
      '```bash',
      '# This is a shell comment, not a heading',
      'npm test',
      '```',
      '~~~yaml',
      '## Also inside tilde fence',
      '~~~',
      '### Verification Checklist ###',
    ].join('\n');

    assert.deepEqual(extractHeadings(md), [
      'Main Skill',
      'Workflow',
      'Verification Checklist',
    ]);
  });

  it('validates kebab-case skill IDs strictly', () => {
    assert.equal(isValidSkillId('pr-diff-review'), true);
    assert.equal(isValidSkillId('k8s-pod-debug2'), true);
    assert.equal(isValidSkillId('../escape'), false);
    assert.equal(isValidSkillId('Bad_Case'), false);
    assert.equal(isValidSkillId('-leading'), false);
    assert.equal(isValidSkillId('trailing-'), false);
    assert.equal(isValidSkillId('a'), false);
  });
});

describe('registry loader & pack selectors', () => {
  it('loads skills with computed tokens/sha256 and resolves pack/all/id selectors', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const skills = loadRegistry(regDir);
    assert.equal(skills.length, 4);
    for (const s of skills) {
      assert.equal(s.metaValidationErrors.length, 0);
      assert.equal(s.evalValidationErrors.length, 0);
      assert.ok(s.totalTokens > s.bodyTokens);
      assert.ok(s.frontmatterTokens > 0);
      assert.match(s.sha256, /^[0-9a-f]{64}$/);
    }

    const allSel = resolveSkillSelectors(skills, ['all']);
    assert.equal(allSel.matched.length, 4);
    assert.equal(allSel.unknown.length, 0);

    const qualitySel = resolveSkillSelectors(skills, ['pack:quality']);
    assert.deepEqual(
      qualitySel.matched.map((s) => s.id),
      ['flaky-test-triage', 'react-a11y-audit'],
    );

    const mixedSel = resolveSkillSelectors(skills, [
      'pack:ops',
      'pr-diff-review',
      'nonexistent-skill',
      'pack:invalid',
    ]);
    assert.deepEqual(
      mixedSel.matched.map((s) => s.id),
      ['postgres-safe-migration', 'pr-diff-review'],
    );
    assert.deepEqual(mixedSel.unknown, ['nonexistent-skill', 'pack:invalid']);
  });
});
