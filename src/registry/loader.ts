import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { estimateTokens, sha256Hex } from '../tokens.js';
import {
  AGENT_TARGETS,
  SKILL_CATEGORIES,
  SKILL_PACKS,
  type AgentTarget,
  type LoadedSkill,
  type SkillCategory,
  type SkillEvalSpec,
  type SkillFrontmatter,
  type SkillMeta,
  type SkillPack,
} from '../types.js';

export const KEBAB_ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidSkillId(id: string): boolean {
  return id.length >= 2 && id.length <= 64 && KEBAB_ID_RE.test(id);
}

/**
 * Resolves the bundled `registry/` directory relative to compiled `dist/registry/loader.js`
 * (or `src/registry/loader.ts`).
 */
export function resolveDefaultRegistryDir(): string {
  const currentFile = fileURLToPath(import.meta.url);
  const currentDir = path.dirname(currentFile);
  const candidateRoot = path.resolve(currentDir, '..', '..', 'registry');
  if (fs.existsSync(candidateRoot)) {
    return candidateRoot;
  }
  const fallbackSibling = path.resolve(currentDir, '..', 'registry');
  if (fs.existsSync(fallbackSibling)) {
    return fallbackSibling;
  }
  return candidateRoot;
}

function unquoteYamlScalar(value: string): string {
  const trimmed = value.trim();
  if (trimmed.length >= 2) {
    if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
      return trimmed
        .slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\t/g, '\t')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
    }
    if (trimmed.startsWith("'") && trimmed.endsWith("'")) {
      return trimmed.slice(1, -1).replace(/''/g, "'");
    }
  }
  return trimmed;
}

/**
 * Parses YAML frontmatter (`--- ... ---`) supporting plain scalars, single/double
 * quoted strings, folded (`>`, `>-`, `>+`) and literal (`|`, `|-`, `|+`) block scalars,
 * and indented multi-line continuation lines.
 */
export function parseFrontmatter(rawContent: string): {
  frontmatter: SkillFrontmatter | null;
  body: string;
} {
  const normalized = rawContent.replace(/\r\n/g, '\n');
  const withoutLeadingBom = normalized.startsWith('\uFEFF') ? normalized.slice(1) : normalized;

  if (!/^---\s*\n/.test(withoutLeadingBom)) {
    return { frontmatter: null, body: rawContent };
  }

  const lines = withoutLeadingBom.split('\n');
  let closingIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (line !== undefined && /^---\s*$/.test(line)) {
      closingIndex = i;
      break;
    }
  }

  if (closingIndex === -1) {
    return { frontmatter: null, body: rawContent };
  }

  const yamlLines = lines.slice(1, closingIndex);
  const rawFrontmatterBlock = lines.slice(0, closingIndex + 1).join('\n');
  const body = lines.slice(closingIndex + 1).join('\n');

  const fields: Record<string, string> = {};
  let i = 0;

  while (i < yamlLines.length) {
    const line = yamlLines[i] ?? '';
    const trimmed = line.trim();
    if (trimmed === '' || trimmed.startsWith('#')) {
      i++;
      continue;
    }

    const keyMatch = /^([A-Za-z0-9_-]+)\s*:\s*(.*)$/.exec(line);
    if (!keyMatch) {
      i++;
      continue;
    }

    const key = keyMatch[1] ?? '';
    const rest = (keyMatch[2] ?? '').trim();

    // Block scalar: |, |-, |+, >, >-, >+
    if (/^[|>][+-]?$/.test(rest)) {
      const isFolded = rest.startsWith('>');
      const blockLines: string[] = [];
      let blockIndent: number | null = null;
      i++;

      while (i < yamlLines.length) {
        const nextLine = yamlLines[i] ?? '';
        if (nextLine.trim() === '') {
          blockLines.push('');
          i++;
          continue;
        }
        const indentMatch = /^(\s+)/.exec(nextLine);
        if (!indentMatch) {
          break;
        }
        const indentLen = (indentMatch[1] ?? '').length;
        if (blockIndent === null) {
          blockIndent = indentLen;
        }
        if (indentLen < blockIndent) {
          break;
        }
        blockLines.push(nextLine.slice(blockIndent));
        i++;
      }

      // Trim trailing blank lines in block scalar
      while (blockLines.length > 0 && blockLines[blockLines.length - 1] === '') {
        blockLines.pop();
      }

      if (isFolded) {
        const paragraphs: string[] = [];
        let current: string[] = [];
        for (const bl of blockLines) {
          if (bl.trim() === '') {
            if (current.length > 0) {
              paragraphs.push(current.join(' '));
              current = [];
            }
          } else {
            current.push(bl.trim());
          }
        }
        if (current.length > 0) {
          paragraphs.push(current.join(' '));
        }
        fields[key] = paragraphs.join('\n');
      } else {
        fields[key] = blockLines.join('\n');
      }
      continue;
    }

    // Empty value on key line -> check indented continuation lines
    if (rest === '') {
      const contLines: string[] = [];
      i++;
      while (i < yamlLines.length) {
        const nextLine = yamlLines[i] ?? '';
        if (nextLine.trim() === '') {
          i++;
          continue;
        }
        if (!/^\s+/.test(nextLine)) {
          break;
        }
        contLines.push(nextLine.trim());
        i++;
      }
      fields[key] = unquoteYamlScalar(contLines.join(' '));
      continue;
    }

    // Plain or quoted value, optionally with indented continuation lines
    const scalarParts = [rest];
    i++;
    const isSingleLineQuoted =
      (rest.startsWith('"') && rest.endsWith('"') && rest.length >= 2) ||
      (rest.startsWith("'") && rest.endsWith("'") && rest.length >= 2);
    if (!isSingleLineQuoted) {
      while (i < yamlLines.length) {
        const nextLine = yamlLines[i] ?? '';
        if (!/^\s+\S/.test(nextLine)) {
          break;
        }
        scalarParts.push(nextLine.trim());
        i++;
      }
    }

    fields[key] = unquoteYamlScalar(scalarParts.join(' '));
  }

  const name = fields['name'] ?? '';
  const description = fields['description'] ?? '';
  const extra: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k !== 'name' && k !== 'description') {
      extra[k] = v;
    }
  }

  return {
    frontmatter: {
      name,
      description,
      raw: rawFrontmatterBlock,
      extra,
    },
    body,
  };
}

/**
 * Extracts Markdown headings (`#` .. `######`) while ignoring lines inside fenced code blocks.
 */
export function extractHeadings(markdownBody: string): string[] {
  const headings: string[] = [];
  const lines = markdownBody.replace(/\r\n/g, '\n').split('\n');
  let inFence = false;
  let fenceMarker = '';

  for (const line of lines) {
    const fenceMatch = /^\s*(`{3,}|~{3,})/.exec(line);
    if (fenceMatch) {
      const marker = (fenceMatch[1] ?? '').charAt(0);
      if (!inFence) {
        inFence = true;
        fenceMarker = marker;
      } else if (marker === fenceMarker) {
        inFence = false;
        fenceMarker = '';
      }
      continue;
    }

    if (inFence) {
      continue;
    }

    const headingMatch = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (headingMatch && headingMatch[1]) {
      headings.push(headingMatch[1].trim());
    }
  }

  return headings;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function validateSkillMeta(
  raw: unknown,
  expectedId: string,
): { meta: SkillMeta; errors: string[] } {
  const errors: string[] = [];
  const fallback: SkillMeta = {
    id: expectedId,
    title: expectedId,
    category: 'architecture',
    pack: 'core',
    tags: [],
    agents: ['claude', 'codex', 'antigravity', 'cursor'],
    version: '0.1.0',
    author: 'amu815',
    summary: '',
  };

  if (!isRecord(raw)) {
    errors.push('meta.json must be a JSON object.');
    return { meta: fallback, errors };
  }

  const id = typeof raw['id'] === 'string' ? raw['id'].trim() : '';
  if (!id || id !== expectedId) {
    errors.push(`meta.json "id" ("${id}") must match folder "${expectedId}".`);
  }

  const title = typeof raw['title'] === 'string' ? raw['title'].trim() : '';
  if (!title) {
    errors.push('meta.json "title" must be a non-empty string.');
  }

  const rawCategory = raw['category'];
  const categoryValid =
    typeof rawCategory === 'string' &&
    (SKILL_CATEGORIES as readonly string[]).includes(rawCategory);
  if (!categoryValid) {
    errors.push(
      `meta.json "category" must be one of: ${SKILL_CATEGORIES.join(', ')}.`,
    );
  }

  const rawPack = raw['pack'];
  const packValid =
    typeof rawPack === 'string' && (SKILL_PACKS as readonly string[]).includes(rawPack);
  if (!packValid) {
    errors.push(`meta.json "pack" must be one of: ${SKILL_PACKS.join(', ')}.`);
  }

  const rawTags = raw['tags'];
  const tagsValid =
    isStringArray(rawTags) &&
    rawTags.length > 0 &&
    rawTags.every((t) => t.trim().length > 0);
  if (!tagsValid) {
    errors.push('meta.json "tags" must be a non-empty string array.');
  }

  const rawAgents = raw['agents'];
  const agentsValid =
    isStringArray(rawAgents) &&
    rawAgents.length > 0 &&
    rawAgents.every((a) => (AGENT_TARGETS as readonly string[]).includes(a));
  if (!agentsValid) {
    errors.push(
      `meta.json "agents" must be a non-empty subset of: ${AGENT_TARGETS.join(', ')}.`,
    );
  }

  const version = typeof raw['version'] === 'string' ? raw['version'].trim() : '';
  if (!version) {
    errors.push('meta.json "version" must be a non-empty string.');
  }

  const author = typeof raw['author'] === 'string' ? raw['author'].trim() : '';
  if (!author) {
    errors.push('meta.json "author" must be a non-empty string.');
  }

  const summary = typeof raw['summary'] === 'string' ? raw['summary'].trim() : '';
  if (!summary) {
    errors.push('meta.json "summary" must be a non-empty string.');
  }

  return {
    meta: {
      id: id || expectedId,
      title: title || expectedId,
      category: categoryValid ? (rawCategory as SkillCategory) : fallback.category,
      pack: packValid ? (rawPack as SkillPack) : fallback.pack,
      tags: tagsValid ? rawTags.map((t) => t.trim()) : [],
      agents: agentsValid ? (rawAgents as AgentTarget[]) : fallback.agents,
      version: version || fallback.version,
      author: author || fallback.author,
      summary,
    },
    errors,
  };
}

export function validateSkillEvalSpec(
  raw: unknown,
  expectedId: string,
): { evalSpec: SkillEvalSpec; errors: string[] } {
  const errors: string[] = [];
  const fallback: SkillEvalSpec = {
    skillId: expectedId,
    shouldTrigger: [],
    shouldNotTrigger: [],
    requiredHeadings: [],
    requiredKeywords: [],
  };

  if (!isRecord(raw)) {
    errors.push('eval.json must be a JSON object.');
    return { evalSpec: fallback, errors };
  }

  const skillId = typeof raw['skillId'] === 'string' ? raw['skillId'].trim() : '';
  if (!skillId || skillId !== expectedId) {
    errors.push(`eval.json "skillId" ("${skillId}") must match folder "${expectedId}".`);
  }

  const shouldTrigger = raw['shouldTrigger'];
  const stValid =
    isStringArray(shouldTrigger) &&
    shouldTrigger.length > 0 &&
    shouldTrigger.every((p) => p.trim().length > 0);
  if (!stValid) {
    errors.push('eval.json "shouldTrigger" must be a non-empty string array.');
  }

  const shouldNotTrigger = raw['shouldNotTrigger'];
  const sntValid =
    isStringArray(shouldNotTrigger) &&
    shouldNotTrigger.length > 0 &&
    shouldNotTrigger.every((p) => p.trim().length > 0);
  if (!sntValid) {
    errors.push('eval.json "shouldNotTrigger" must be a non-empty string array.');
  }

  const requiredHeadings = raw['requiredHeadings'];
  const rhValid = isStringArray(requiredHeadings);
  if (!rhValid) {
    errors.push('eval.json "requiredHeadings" must be a string array.');
  }

  const requiredKeywords = raw['requiredKeywords'];
  const rkValid = isStringArray(requiredKeywords);
  if (!rkValid) {
    errors.push('eval.json "requiredKeywords" must be a string array.');
  }

  return {
    evalSpec: {
      skillId: skillId || expectedId,
      shouldTrigger: stValid ? shouldTrigger : [],
      shouldNotTrigger: sntValid ? shouldNotTrigger : [],
      requiredHeadings: rhValid ? requiredHeadings : [],
      requiredKeywords: rkValid ? requiredKeywords : [],
    },
    errors,
  };
}

/**
 * Loads a single skill directory containing `SKILL.md`, `meta.json`, and `eval.json`.
 */
export function loadSkillDir(skillDir: string): LoadedSkill {
  const resolvedDir = path.resolve(skillDir);
  const id = path.basename(resolvedDir);
  const skillFilePath = path.join(resolvedDir, 'SKILL.md');
  const metaFilePath = path.join(resolvedDir, 'meta.json');
  const evalFilePath = path.join(resolvedDir, 'eval.json');

  if (!fs.existsSync(skillFilePath)) {
    throw new Error(`Missing SKILL.md in skill directory: ${resolvedDir}`);
  }

  const rawContent = fs.readFileSync(skillFilePath, 'utf8');
  const { frontmatter, body } = parseFrontmatter(rawContent);
  const headings = extractHeadings(body);

  let metaResult: { meta: SkillMeta; errors: string[] };
  if (!fs.existsSync(metaFilePath)) {
    metaResult = validateSkillMeta(null, id);
    metaResult.errors = ['Missing meta.json file.'];
  } else {
    try {
      const parsedMeta: unknown = JSON.parse(fs.readFileSync(metaFilePath, 'utf8'));
      metaResult = validateSkillMeta(parsedMeta, id);
    } catch (err) {
      metaResult = validateSkillMeta(null, id);
      metaResult.errors = [
        `Invalid JSON in meta.json: ${err instanceof Error ? err.message : String(err)}`,
      ];
    }
  }

  let evalResult: { evalSpec: SkillEvalSpec; errors: string[] };
  if (!fs.existsSync(evalFilePath)) {
    evalResult = validateSkillEvalSpec(null, id);
    evalResult.errors = ['Missing eval.json file.'];
  } else {
    try {
      const parsedEval: unknown = JSON.parse(fs.readFileSync(evalFilePath, 'utf8'));
      evalResult = validateSkillEvalSpec(parsedEval, id);
    } catch (err) {
      evalResult = validateSkillEvalSpec(null, id);
      evalResult.errors = [
        `Invalid JSON in eval.json: ${err instanceof Error ? err.message : String(err)}`,
      ];
    }
  }

  const frontmatterTokens = frontmatter ? estimateTokens(frontmatter.raw) : 0;
  const bodyTokens = estimateTokens(body);
  const totalTokens = estimateTokens(rawContent);
  const sha256 = sha256Hex(rawContent);

  return {
    id,
    dirPath: resolvedDir,
    skillFilePath,
    rawContent,
    frontmatter,
    body,
    headings,
    meta: metaResult.meta,
    evalSpec: evalResult.evalSpec,
    frontmatterTokens,
    bodyTokens,
    totalTokens,
    sha256,
    metaValidationErrors: metaResult.errors,
    evalValidationErrors: evalResult.errors,
  };
}

/**
 * Loads all skills from a registry directory sorted alphabetically by skill ID.
 */
export function loadRegistry(registryDir?: string): LoadedSkill[] {
  const dir = path.resolve(registryDir ?? resolveDefaultRegistryDir());
  if (!fs.existsSync(dir)) {
    throw new Error(`Registry directory not found: ${dir}`);
  }

  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name));

  const skills: LoadedSkill[] = [];
  for (const entry of entries) {
    const subDir = path.join(dir, entry.name);
    if (fs.existsSync(path.join(subDir, 'SKILL.md'))) {
      skills.push(loadSkillDir(subDir));
    }
  }

  return skills;
}

/**
 * Resolves skill selectors supporting individual skill IDs, `all`,
 * `pack:core`, `pack:quality`, `pack:ops`, and `category:<name>`.
 */
export function resolveSkillSelectors(
  skills: LoadedSkill[],
  selectors: string[],
): { matched: LoadedSkill[]; unknown: string[] } {
  const byId = new Map<string, LoadedSkill>();
  for (const skill of skills) {
    byId.set(skill.id, skill);
  }

  const matchedMap = new Map<string, LoadedSkill>();
  const unknown: string[] = [];

  for (const rawSelector of selectors) {
    const selector = rawSelector.trim();
    if (!selector) {
      continue;
    }

    if (selector === 'all') {
      for (const skill of skills) {
        matchedMap.set(skill.id, skill);
      }
      continue;
    }

    if (selector.startsWith('pack:')) {
      const packName = selector.slice('pack:'.length);
      if (!(SKILL_PACKS as readonly string[]).includes(packName)) {
        unknown.push(selector);
        continue;
      }
      for (const skill of skills) {
        if (skill.meta.pack === packName) {
          matchedMap.set(skill.id, skill);
        }
      }
      continue;
    }

    if (selector.startsWith('category:')) {
      const categoryName = selector.slice('category:'.length);
      if (!(SKILL_CATEGORIES as readonly string[]).includes(categoryName)) {
        unknown.push(selector);
        continue;
      }
      for (const skill of skills) {
        if (skill.meta.category === categoryName) {
          matchedMap.set(skill.id, skill);
        }
      }
      continue;
    }

    const exact = byId.get(selector);
    if (exact) {
      matchedMap.set(exact.id, exact);
    } else {
      unknown.push(selector);
    }
  }

  return {
    matched: Array.from(matchedMap.values()),
    unknown,
  };
}
