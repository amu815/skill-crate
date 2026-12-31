import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { evaluateCrate } from '../eval/evaluate.js';
import {
  checkInstalledStatus,
  installSkills,
  LOCKFILE_NAME,
  removeSkills,
} from '../installer/install.js';
import { lintSkill } from '../linter/lint.js';
import { loadRegistry } from '../registry/loader.js';
import { scaffoldNewSkill } from '../scaffold/new-skill.js';
import { createSampleRegistry, createTempDir } from './fixtures.js';

describe('cross-agent installer, lockfile tamper detection & path containment', () => {
  it('installs to all 4 local and global agent targets and verifies SHA-256 lockfile health', (t) => {
    const regDir = createSampleRegistry();
    const workspaceDir = createTempDir('skill-crate-ws-');
    const fakeHomeDir = createTempDir('skill-crate-home-');
    t.after(() => {
      fs.rmSync(regDir, { recursive: true, force: true });
      fs.rmSync(workspaceDir, { recursive: true, force: true });
      fs.rmSync(fakeHomeDir, { recursive: true, force: true });
    });

    const skills = loadRegistry(regDir);
    const prSkill = skills.find((s) => s.id === 'pr-diff-review');
    assert.ok(prSkill);

    // Local install to all 4 agents
    const localRes = installSkills([prSkill], { to: 'all', dir: workspaceDir });
    assert.equal(localRes.installed.length, 4);
    assert.ok(fs.existsSync(path.join(workspaceDir, '.claude/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(workspaceDir, '.agents/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(workspaceDir, '.agent/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(workspaceDir, '.cursor/skills/pr-diff-review/SKILL.md')));

    // Global install to all 4 agents (verifying distinct ~/.codex and ~/.agents paths)
    const globalRes = installSkills([prSkill], {
      to: 'all',
      global: true,
      homeDir: fakeHomeDir,
    });
    assert.equal(globalRes.installed.length, 4);
    assert.ok(fs.existsSync(path.join(fakeHomeDir, '.claude/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeHomeDir, '.codex/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeHomeDir, '.agents/skills/pr-diff-review/SKILL.md')));
    assert.ok(fs.existsSync(path.join(fakeHomeDir, '.cursor/skills/pr-diff-review/SKILL.md')));

    // Verify clean status
    const okStatus = checkInstalledStatus({ dir: workspaceDir });
    assert.equal(okStatus.allHealthy, true);
    assert.equal(okStatus.entries.length, 4);
    assert.ok(okStatus.entries.every((e) => e.status === 'OK'));

    // Tamper with Claude skill file -> MODIFIED
    const claudeSkillPath = path.join(workspaceDir, '.claude/skills/pr-diff-review/SKILL.md');
    fs.appendFileSync(claudeSkillPath, '\n<!-- local edit -->\n', 'utf8');

    // Delete Cursor skill file -> MISSING
    const cursorSkillPath = path.join(workspaceDir, '.cursor/skills/pr-diff-review/SKILL.md');
    fs.unlinkSync(cursorSkillPath);

    const driftStatus = checkInstalledStatus({ dir: workspaceDir });
    assert.equal(driftStatus.allHealthy, false);
    const claudeEntry = driftStatus.entries.find((e) => e.agent === 'claude');
    const cursorEntry = driftStatus.entries.find((e) => e.agent === 'cursor');
    const codexEntry = driftStatus.entries.find((e) => e.agent === 'codex');
    assert.equal(claudeEntry?.status, 'MODIFIED');
    assert.equal(cursorEntry?.status, 'MISSING');
    assert.equal(codexEntry?.status, 'OK');

    // Remove from all agents
    const removed = removeSkills(['pr-diff-review'], { to: 'all', dir: workspaceDir });
    assert.equal(removed.lockFile.entries.length, 0);
    assert.equal(fs.existsSync(claudeSkillPath), false);
  });

  it('blocks path traversal IDs, symlink escapes, and tampered lockfile paths', (t) => {
    const regDir = createSampleRegistry();
    const workspaceDir = createTempDir('skill-crate-secws-');
    const outsideDir = createTempDir('skill-crate-outside-');
    t.after(() => {
      fs.rmSync(regDir, { recursive: true, force: true });
      fs.rmSync(workspaceDir, { recursive: true, force: true });
      fs.rmSync(outsideDir, { recursive: true, force: true });
    });

    const skills = loadRegistry(regDir);
    const sample = skills[0];
    assert.ok(sample);

    // 1. Reject traversal skill IDs
    const maliciousSkill = { ...sample, id: '../../escape-attempt' };
    assert.throws(
      () => installSkills([maliciousSkill], { to: 'claude', dir: workspaceDir }),
      /Invalid skill ID/,
    );
    assert.throws(
      () => removeSkills(['../escape'], { to: 'claude', dir: workspaceDir }),
      /Invalid skill ID/,
    );

    // 2. Reject symlink escape inside .claude/skills
    const claudeParent = path.join(workspaceDir, '.claude');
    fs.mkdirSync(claudeParent, { recursive: true });
    fs.symlinkSync(outsideDir, path.join(claudeParent, 'skills'));

    assert.throws(
      () => installSkills([sample], { to: 'claude', dir: workspaceDir }),
      /symbolic link/,
    );
    fs.unlinkSync(path.join(claudeParent, 'skills'));

    // 3. Reject tampered lockfile pointing outside workspace
    fs.writeFileSync(
      path.join(workspaceDir, LOCKFILE_NAME),
      JSON.stringify({
        version: '0.1.0',
        installedAt: new Date().toISOString(),
        entries: [
          {
            skillId: 'evil',
            agent: 'claude',
            relPath: '../../outside.txt',
            sha256: '0'.repeat(64),
            tokens: 10,
          },
        ],
      }),
      'utf8',
    );
    assert.throws(() => checkInstalledStatus({ dir: workspaceDir }), /escapes root/);
  });
});

describe('contributor scaffolder (skill-crate new)', () => {
  it('scaffolds a valid skill that immediately passes lint and eval', (t) => {
    const emptyReg = createTempDir('skill-crate-new-');
    t.after(() => fs.rmSync(emptyReg, { recursive: true, force: true }));

    const res = scaffoldNewSkill('graphql-schema-evolution', emptyReg);
    assert.equal(res.filesCreated.length, 3);

    // Refuses duplicate directory or invalid IDs
    assert.throws(
      () => scaffoldNewSkill('graphql-schema-evolution', emptyReg),
      /already exists/,
    );
    assert.throws(() => scaffoldNewSkill('../bad-id', emptyReg), /Invalid skill ID/);

    const loaded = loadRegistry(emptyReg);
    assert.equal(loaded.length, 1);
    const skill = loaded[0];
    assert.ok(skill);

    const lintRep = lintSkill(skill);
    assert.equal(lintRep.passed, true);
    assert.equal(lintRep.securityPassed, true);
    assert.equal(lintRep.errorCount, 0);
    assert.equal(lintRep.warningCount, 0);
    assert.equal(lintRep.lintScore, 100);

    const evalRep = evaluateCrate(loaded);
    assert.equal(evalRep.allPassed, true);
    assert.equal(evalRep.meanF1, 1);
  });
});
