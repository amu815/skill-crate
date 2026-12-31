import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { isValidSkillId } from '../registry/loader.js';
import { sha256Hex } from '../tokens.js';
import {
  AGENT_TARGETS,
  PACKAGE_VERSION,
  type AgentTarget,
  type InstalledEntryStatus,
  type LoadedSkill,
  type LockEntry,
  type LockFile,
} from '../types.js';

export const LOCKFILE_NAME = '.skill-crate.lock.json';

export interface InstallTargetOptions {
  to?: AgentTarget | 'all' | AgentTarget[];
  global?: boolean;
  dir?: string;
  homeDir?: string;
}

export interface InstallResult {
  rootDir: string;
  lockFilePath: string;
  installed: LockEntry[];
  lockFile: LockFile;
}

export interface RemoveResult {
  rootDir: string;
  lockFilePath: string;
  removedPaths: string[];
  lockFile: LockFile;
}

export interface StatusReport {
  rootDir: string;
  lockFilePath: string;
  hasLockFile: boolean;
  allHealthy: boolean;
  entries: InstalledEntryStatus[];
}

export function resolveTargetAgents(
  to?: AgentTarget | 'all' | AgentTarget[] | string,
): AgentTarget[] {
  if (!to || to === 'all') {
    return [...AGENT_TARGETS];
  }
  if (Array.isArray(to)) {
    for (const item of to) {
      if (!(AGENT_TARGETS as readonly string[]).includes(item)) {
        throw new Error(
          `Invalid agent target "${String(item)}". Expected one of: ${AGENT_TARGETS.join(', ')}, all.`,
        );
      }
    }
    return Array.from(new Set(to));
  }

  const parts = to
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.includes('all')) {
    return [...AGENT_TARGETS];
  }
  const validated: AgentTarget[] = [];
  for (const p of parts) {
    if (!(AGENT_TARGETS as readonly string[]).includes(p)) {
      throw new Error(
        `Invalid agent target "${p}". Expected one of: ${AGENT_TARGETS.join(', ')}, all.`,
      );
    }
    const target = p as AgentTarget;
    if (!validated.includes(target)) {
      validated.push(target);
    }
  }
  return validated;
}

/**
 * Returns the relative skills directory for each supported coding agent
 * in workspace mode vs global (`~`) mode.
 */
export function getAgentSkillsRelDir(agent: AgentTarget, isGlobal: boolean): string {
  switch (agent) {
    case 'claude':
      return '.claude/skills';
    case 'codex':
      return isGlobal ? '.codex/skills' : '.agents/skills';
    case 'antigravity':
      return isGlobal ? '.agents/skills' : '.agent/skills';
    case 'cursor':
      return '.cursor/skills';
  }
}

function resolveBaseRoot(options?: {
  global?: boolean;
  dir?: string;
  homeDir?: string;
}): string {
  const rawRoot = options?.global
    ? (options.homeDir ?? os.homedir())
    : (options?.dir ?? process.cwd());
  const absRoot = path.resolve(rawRoot);
  if (!fs.existsSync(absRoot)) {
    fs.mkdirSync(absRoot, { recursive: true });
  }
  return fs.realpathSync(absRoot);
}

function lstatIfExists(targetPath: string): fs.Stats | null {
  try {
    return fs.lstatSync(targetPath);
  } catch {
    return null;
  }
}

/**
 * Enforces strict path containment within `canonicalRoot` and rejects any symbolic link
 * along the path hierarchy to prevent symlink-escape writes/reads/deletions.
 */
export function assertSafeContainedPath(canonicalRoot: string, candidatePath: string): string {
  const resolvedCandidate = path.resolve(candidatePath);
  const rel = path.relative(canonicalRoot, resolvedCandidate);

  if (rel === '' || rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(
      `Security violation: target path "${candidatePath}" escapes root directory "${canonicalRoot}".`,
    );
  }

  const segments = rel.split(path.sep).filter(Boolean);
  let current = canonicalRoot;

  for (const seg of segments) {
    if (seg === '.' || seg === '..') {
      throw new Error(`Security violation: illegal traversal segment in "${rel}".`);
    }
    current = path.join(current, seg);
    const stat = lstatIfExists(current);
    if (stat) {
      if (stat.isSymbolicLink()) {
        throw new Error(
          `Security violation: refusing to traverse symbolic link "${current}".`,
        );
      }
      const realCurrent = fs.realpathSync(current);
      const realRel = path.relative(canonicalRoot, realCurrent);
      if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
        throw new Error(
          `Security violation: resolved path "${realCurrent}" escapes root "${canonicalRoot}".`,
        );
      }
    }
  }

  return resolvedCandidate;
}

function toPosixPath(relPath: string): string {
  return relPath.split(path.sep).join('/');
}

function readExistingLockFile(canonicalRoot: string): LockFile | null {
  const lockPath = assertSafeContainedPath(canonicalRoot, path.join(canonicalRoot, LOCKFILE_NAME));
  if (!fs.existsSync(lockPath)) {
    return null;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as Partial<LockFile>;
    if (!Array.isArray(parsed.entries)) {
      return null;
    }
    return {
      version: typeof parsed.version === 'string' ? parsed.version : PACKAGE_VERSION,
      installedAt:
        typeof parsed.installedAt === 'string' ? parsed.installedAt : new Date().toISOString(),
      entries: parsed.entries.filter(
        (e): e is LockEntry =>
          typeof e === 'object' &&
          e !== null &&
          typeof e.skillId === 'string' &&
          typeof e.agent === 'string' &&
          typeof e.relPath === 'string' &&
          typeof e.sha256 === 'string' &&
          typeof e.tokens === 'number',
      ),
    };
  } catch {
    return null;
  }
}

function writeLockFile(canonicalRoot: string, entries: LockEntry[]): LockFile {
  const lockPath = assertSafeContainedPath(canonicalRoot, path.join(canonicalRoot, LOCKFILE_NAME));
  const sortedEntries = [...entries].sort((a, b) => {
    const idCmp = a.skillId.localeCompare(b.skillId);
    if (idCmp !== 0) {
      return idCmp;
    }
    return a.agent.localeCompare(b.agent);
  });

  const lockFile: LockFile = {
    version: PACKAGE_VERSION,
    installedAt: new Date().toISOString(),
    entries: sortedEntries,
  };

  fs.writeFileSync(lockPath, JSON.stringify(lockFile, null, 2) + '\n', 'utf8');
  return lockFile;
}

/**
 * Safely installs one or more loaded skills to the selected coding agent directories
 * and updates `.skill-crate.lock.json` with SHA-256 integrity digests.
 */
export function installSkills(
  skills: LoadedSkill[],
  options?: InstallTargetOptions,
): InstallResult {
  const isGlobal = Boolean(options?.global);
  const agents = resolveTargetAgents(options?.to);
  const canonicalRoot = resolveBaseRoot(options);

  for (const skill of skills) {
    if (!isValidSkillId(skill.id)) {
      throw new Error(
        `Invalid skill ID "${skill.id}". Skill IDs must match kebab-case (^[a-z0-9]+(?:-[a-z0-9]+)*$).`,
      );
    }
  }

  const existingLock = readExistingLockFile(canonicalRoot);
  const entryMap = new Map<string, LockEntry>();
  if (existingLock) {
    for (const entry of existingLock.entries) {
      entryMap.set(`${entry.skillId}::${entry.agent}`, entry);
    }
  }

  const newlyInstalled: LockEntry[] = [];

  for (const skill of skills) {
    for (const agent of agents) {
      const relDir = getAgentSkillsRelDir(agent, isGlobal);
      const relSkillFile = toPosixPath(path.posix.join(relDir, skill.id, 'SKILL.md'));
      const absTarget = assertSafeContainedPath(
        canonicalRoot,
        path.join(canonicalRoot, relSkillFile),
      );

      const parentDir = path.dirname(absTarget);
      assertSafeContainedPath(canonicalRoot, parentDir);
      fs.mkdirSync(parentDir, { recursive: true });
      // Re-assert containment after directory creation
      assertSafeContainedPath(canonicalRoot, absTarget);

      fs.writeFileSync(absTarget, skill.rawContent, 'utf8');
      const digest = sha256Hex(skill.rawContent);

      const lockEntry: LockEntry = {
        skillId: skill.id,
        agent,
        relPath: relSkillFile,
        sha256: digest,
        tokens: skill.totalTokens,
      };
      entryMap.set(`${skill.id}::${agent}`, lockEntry);
      newlyInstalled.push(lockEntry);
    }
  }

  const lockFile = writeLockFile(canonicalRoot, Array.from(entryMap.values()));
  return {
    rootDir: canonicalRoot,
    lockFilePath: path.join(canonicalRoot, LOCKFILE_NAME),
    installed: newlyInstalled,
    lockFile,
  };
}

/**
 * Safely removes installed skills for the selected coding agents and updates `.skill-crate.lock.json`.
 */
export function removeSkills(
  skillIds: string[],
  options?: InstallTargetOptions,
): RemoveResult {
  const isGlobal = Boolean(options?.global);
  const agents = resolveTargetAgents(options?.to);
  const canonicalRoot = resolveBaseRoot(options);

  for (const id of skillIds) {
    if (!isValidSkillId(id)) {
      throw new Error(
        `Invalid skill ID "${id}". Skill IDs must match kebab-case (^[a-z0-9]+(?:-[a-z0-9]+)*$).`,
      );
    }
  }

  const existingLock = readExistingLockFile(canonicalRoot);
  const entryMap = new Map<string, LockEntry>();
  if (existingLock) {
    for (const entry of existingLock.entries) {
      entryMap.set(`${entry.skillId}::${entry.agent}`, entry);
    }
  }

  const removedPaths: string[] = [];

  for (const id of skillIds) {
    for (const agent of agents) {
      const relDir = getAgentSkillsRelDir(agent, isGlobal);
      const relSkillFile = toPosixPath(path.posix.join(relDir, id, 'SKILL.md'));
      const absTarget = assertSafeContainedPath(
        canonicalRoot,
        path.join(canonicalRoot, relSkillFile),
      );

      if (fs.existsSync(absTarget)) {
        fs.unlinkSync(absTarget);
        removedPaths.push(relSkillFile);
      }

      const skillFolder = path.dirname(absTarget);
      if (fs.existsSync(skillFolder)) {
        assertSafeContainedPath(canonicalRoot, skillFolder);
        const remaining = fs.readdirSync(skillFolder);
        if (remaining.length === 0) {
          fs.rmdirSync(skillFolder);
        }
      }

      entryMap.delete(`${id}::${agent}`);
    }
  }

  const lockFile = writeLockFile(canonicalRoot, Array.from(entryMap.values()));
  return {
    rootDir: canonicalRoot,
    lockFilePath: path.join(canonicalRoot, LOCKFILE_NAME),
    removedPaths,
    lockFile,
  };
}

/**
 * Verifies every entry recorded in `.skill-crate.lock.json` against on-disk SHA-256 digests,
 * reporting `OK`, `MODIFIED` (tampered/edited locally), or `MISSING`.
 */
export function checkInstalledStatus(options?: {
  global?: boolean;
  dir?: string;
  homeDir?: string;
}): StatusReport {
  const canonicalRoot = resolveBaseRoot(options);
  const lockFilePath = assertSafeContainedPath(
    canonicalRoot,
    path.join(canonicalRoot, LOCKFILE_NAME),
  );

  if (!fs.existsSync(lockFilePath)) {
    return {
      rootDir: canonicalRoot,
      lockFilePath,
      hasLockFile: false,
      allHealthy: true,
      entries: [],
    };
  }

  const lock = readExistingLockFile(canonicalRoot);
  if (!lock) {
    throw new Error(`Corrupted or unreadable lockfile at ${lockFilePath}`);
  }

  const entries: InstalledEntryStatus[] = [];

  for (const entry of lock.entries) {
    const absPath = assertSafeContainedPath(
      canonicalRoot,
      path.join(canonicalRoot, entry.relPath),
    );

    if (!fs.existsSync(absPath)) {
      entries.push({
        ...entry,
        absPath,
        status: 'MISSING',
      });
      continue;
    }

    const rawBytes = fs.readFileSync(absPath);
    const actualSha256 = sha256Hex(rawBytes);
    if (actualSha256 === entry.sha256) {
      entries.push({
        ...entry,
        absPath,
        status: 'OK',
        actualSha256,
      });
    } else {
      entries.push({
        ...entry,
        absPath,
        status: 'MODIFIED',
        actualSha256,
      });
    }
  }

  const allHealthy = entries.every((e) => e.status === 'OK');
  return {
    rootDir: canonicalRoot,
    lockFilePath,
    hasLockFile: true,
    allHealthy,
    entries,
  };
}
