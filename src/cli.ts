#!/usr/bin/env node
import * as fs from 'node:fs';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluateCrate } from './eval/evaluate.js';
import {
  checkInstalledStatus,
  installSkills,
  removeSkills,
} from './installer/install.js';
import { lintSkill, lintSkillFile } from './linter/lint.js';
import { startMcpServer } from './mcp/server.js';
import {
  loadRegistry,
  loadSkillDir,
  resolveSkillSelectors,
} from './registry/loader.js';
import { renderHtmlCatalog } from './render/html.js';
import {
  renderMarkdownEvalReport,
  renderMarkdownSkillList,
} from './render/markdown.js';
import { renderSvgScorecard } from './render/svg.js';
import {
  renderEvalReportTable,
  renderInstallSummary,
  renderLintReportsTable,
  renderSearchResultsTable,
  renderSkillListTable,
  renderStatusTable,
} from './render/terminal.js';
import { scaffoldNewSkill } from './scaffold/new-skill.js';
import { SkillSearchIndex } from './search/bm25.js';
import {
  PACKAGE_VERSION,
  SKILL_CATEGORIES,
  SKILL_PACKS,
  type LintReport,
  type SkillCategory,
  type SkillPack,
} from './types.js';

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

const BOOLEAN_FLAGS = new Set([
  'json',
  'markdown',
  'strict',
  'global',
  'help',
  'version',
  'no-color',
]);

const VALUE_FLAGS = new Set([
  'category',
  'pack',
  'tag',
  'limit',
  'to',
  'dir',
  'svg',
  'html',
  'registry',
]);

export function parseCliArgs(argv: string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};

  let i = 0;
  while (i < argv.length) {
    const token = argv[i] ?? '';
    if (token === '-h') {
      flags['help'] = true;
      i++;
      continue;
    }
    if (token === '-v') {
      flags['version'] = true;
      i++;
      continue;
    }
    if (token.startsWith('--')) {
      const withoutDashes = token.slice(2);
      const eqIdx = withoutDashes.indexOf('=');
      if (eqIdx >= 0) {
        const key = withoutDashes.slice(0, eqIdx);
        const val = withoutDashes.slice(eqIdx + 1);
        flags[key] = BOOLEAN_FLAGS.has(key) ? val !== 'false' : val;
        i++;
        continue;
      }

      const key = withoutDashes;
      if (BOOLEAN_FLAGS.has(key)) {
        flags[key] = true;
        i++;
        continue;
      }
      if (VALUE_FLAGS.has(key)) {
        const nextVal = argv[i + 1];
        if (nextVal === undefined || nextVal.startsWith('--')) {
          throw new Error(`Flag "--${key}" requires a value.`);
        }
        flags[key] = nextVal;
        i += 2;
        continue;
      }

      throw new Error(`Unknown option "--${key}". Run "skill-crate --help" for usage.`);
    }

    positionals.push(token);
    i++;
  }

  return { positionals, flags };
}

function getStringFlag(
  flags: Record<string, string | boolean>,
  name: string,
): string | undefined {
  const val = flags[name];
  return typeof val === 'string' ? val : undefined;
}

function getBoolFlag(flags: Record<string, string | boolean>, name: string): boolean {
  return flags[name] === true;
}

export function renderHelpText(): string {
  return `skill-crate v${PACKAGE_VERSION}
Curated, security-audited, token-budgeted SKILL.md library, linter, evaluator & MCP server.

Usage:
  skill-crate list [--category <cat>] [--pack <pack>] [--tag <tag>] [--json] [--markdown]
  skill-crate search <query> [--category <cat>] [--limit <n>] [--json]
  skill-crate add <skill...|all|pack:core|pack:quality|pack:ops> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]
  skill-crate remove <skill...> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]
  skill-crate status [--dir <path>] [--global] [--json]
  skill-crate lint [fileOrDir] [--json] [--strict]
  skill-crate eval [skillId] [--strict] [--json] [--markdown] [--svg <path>] [--html <path>]
  skill-crate new <skill-id> [--registry <dir>]
  skill-crate mcp [--registry <dir>]

Options:
  --registry <dir>   Override skill registry directory
  --no-color         Disable ANSI terminal colors
  -h, --help         Show this help message
  -v, --version      Print package version`;
}

export interface CliIo {
  stdout: (msg: string) => void;
  stderr: (msg: string) => void;
}

const defaultIo: CliIo = {
  stdout: (msg: string) => process.stdout.write(msg + '\n'),
  stderr: (msg: string) => process.stderr.write(msg + '\n'),
};

export async function runCli(argv: string[], io: CliIo = defaultIo): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseCliArgs(argv);
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }

  const { positionals, flags } = parsed;
  const command = positionals[0];

  if (getBoolFlag(flags, 'version')) {
    io.stdout(PACKAGE_VERSION);
    return 0;
  }

  if (getBoolFlag(flags, 'help') || !command) {
    io.stdout(renderHelpText());
    return 0;
  }

  const registryDir = getStringFlag(flags, 'registry');
  const useJson = getBoolFlag(flags, 'json');
  const useMarkdown = getBoolFlag(flags, 'markdown');
  const colorOpt = getBoolFlag(flags, 'no-color') ? false : undefined;

  try {
    switch (command) {
      case 'mcp': {
        // Never write non-JSON-RPC messages to stdout in MCP mode
        await startMcpServer({ registryDir });
        return 0;
      }

      case 'list': {
        let skills = loadRegistry(registryDir);
        const category = getStringFlag(flags, 'category');
        if (category) {
          if (!(SKILL_CATEGORIES as readonly string[]).includes(category)) {
            throw new Error(
              `Invalid category "${category}". Expected one of: ${SKILL_CATEGORIES.join(', ')}.`,
            );
          }
          skills = skills.filter((s) => s.meta.category === category);
        }

        const rawPack = getStringFlag(flags, 'pack');
        if (rawPack) {
          const normalizedPack = rawPack.startsWith('pack:')
            ? rawPack.slice('pack:'.length)
            : rawPack;
          if (!(SKILL_PACKS as readonly string[]).includes(normalizedPack)) {
            throw new Error(
              `Invalid pack "${rawPack}". Expected one of: ${SKILL_PACKS.join(', ')}.`,
            );
          }
          skills = skills.filter((s) => s.meta.pack === normalizedPack);
        }

        const tag = getStringFlag(flags, 'tag');
        if (tag) {
          const lowerTag = tag.toLowerCase();
          skills = skills.filter((s) =>
            s.meta.tags.some((t) => t.toLowerCase() === lowerTag),
          );
        }

        if (useJson) {
          io.stdout(
            JSON.stringify(
              skills.map((s) => ({
                ...s.meta,
                id: s.id,
                frontmatterTokens: s.frontmatterTokens,
                bodyTokens: s.bodyTokens,
                totalTokens: s.totalTokens,
                sha256: s.sha256,
              })),
              null,
              2,
            ),
          );
        } else if (useMarkdown) {
          io.stdout(renderMarkdownSkillList(skills));
        } else {
          io.stdout(renderSkillListTable(skills, { color: colorOpt }));
        }
        return 0;
      }

      case 'search': {
        const query = positionals.slice(1).join(' ').trim();
        if (!query) {
          throw new Error('Usage: skill-crate search <query> [--limit <n>] [--json]');
        }
        const limitStr = getStringFlag(flags, 'limit');
        const limit = limitStr ? Number.parseInt(limitStr, 10) : 10;
        if (Number.isNaN(limit) || limit <= 0) {
          throw new Error(`Invalid --limit "${String(limitStr)}": must be a positive integer.`);
        }

        const rawCategory = getStringFlag(flags, 'category');
        let category: SkillCategory | undefined;
        if (rawCategory) {
          if (!(SKILL_CATEGORIES as readonly string[]).includes(rawCategory)) {
            throw new Error(
              `Invalid category "${rawCategory}". Expected one of: ${SKILL_CATEGORIES.join(', ')}.`,
            );
          }
          category = rawCategory as SkillCategory;
        }

        const rawPack = getStringFlag(flags, 'pack');
        let pack: SkillPack | undefined;
        if (rawPack) {
          const normalized = rawPack.startsWith('pack:') ? rawPack.slice(5) : rawPack;
          if (!(SKILL_PACKS as readonly string[]).includes(normalized)) {
            throw new Error(`Invalid pack "${rawPack}".`);
          }
          pack = normalized as SkillPack;
        }

        const skills = loadRegistry(registryDir);
        const index = new SkillSearchIndex(skills);
        const hits = index.search(query, { category, pack, limit });

        if (useJson) {
          io.stdout(
            JSON.stringify(
              hits.map((h) => ({
                id: h.skill.id,
                title: h.skill.meta.title,
                category: h.skill.meta.category,
                pack: h.skill.meta.pack,
                score: h.score,
                totalTokens: h.skill.totalTokens,
                matchedTerms: h.matchedTerms,
                summary: h.skill.meta.summary,
              })),
              null,
              2,
            ),
          );
        } else {
          io.stdout(renderSearchResultsTable(query, hits, { color: colorOpt }));
        }
        return 0;
      }

      case 'add': {
        const selectors = positionals.slice(1);
        if (selectors.length === 0) {
          throw new Error(
            'Usage: skill-crate add <skill...|all|pack:core|pack:quality|pack:ops> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]',
          );
        }

        const skills = loadRegistry(registryDir);
        const { matched, unknown } = resolveSkillSelectors(skills, selectors);
        if (unknown.length > 0) {
          throw new Error(`Unknown skill or pack selector(s): ${unknown.join(', ')}`);
        }
        if (matched.length === 0) {
          throw new Error('No skills matched the requested selector(s).');
        }

        const toFlag = getStringFlag(flags, 'to') ?? 'all';
        const isGlobal = getBoolFlag(flags, 'global');
        const dirFlag = getStringFlag(flags, 'dir');

        const result = installSkills(matched, {
          to: toFlag as 'all',
          global: isGlobal,
          dir: dirFlag,
        });

        if (useJson) {
          io.stdout(JSON.stringify(result, null, 2));
        } else {
          io.stdout(renderInstallSummary(result, { color: colorOpt }));
        }
        return 0;
      }

      case 'remove': {
        const selectors = positionals.slice(1);
        if (selectors.length === 0) {
          throw new Error(
            'Usage: skill-crate remove <skill...> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]',
          );
        }

        let targetIds: string[];
        if (
          selectors.includes('all') ||
          selectors.some((s) => s.startsWith('pack:') || s.startsWith('category:'))
        ) {
          const skills = loadRegistry(registryDir);
          const { matched, unknown } = resolveSkillSelectors(skills, selectors);
          if (unknown.length > 0) {
            throw new Error(`Unknown skill or pack selector(s): ${unknown.join(', ')}`);
          }
          targetIds = matched.map((s) => s.id);
        } else {
          targetIds = selectors;
        }

        const toFlag = getStringFlag(flags, 'to') ?? 'all';
        const isGlobal = getBoolFlag(flags, 'global');
        const dirFlag = getStringFlag(flags, 'dir');

        const result = removeSkills(targetIds, {
          to: toFlag as 'all',
          global: isGlobal,
          dir: dirFlag,
        });

        if (useJson) {
          io.stdout(JSON.stringify(result, null, 2));
        } else {
          io.stdout(
            `Removed ${result.removedPaths.length} skill file(s). Lockfile updated: ${result.lockFilePath}`,
          );
        }
        return 0;
      }

      case 'status': {
        const isGlobal = getBoolFlag(flags, 'global');
        const dirFlag = getStringFlag(flags, 'dir');
        const report = checkInstalledStatus({
          global: isGlobal,
          dir: dirFlag,
        });

        if (useJson) {
          io.stdout(JSON.stringify(report, null, 2));
        } else {
          io.stdout(renderStatusTable(report, { color: colorOpt }));
        }
        return report.allHealthy ? 0 : 1;
      }

      case 'lint': {
        const targetArg = positionals[1];
        const strict = getBoolFlag(flags, 'strict');
        let reports: LintReport[] = [];

        if (!targetArg) {
          const skills = loadRegistry(registryDir);
          reports = skills.map((s) => lintSkill(s));
        } else {
          const resolvedTarget = path.resolve(targetArg);
          if (!fs.existsSync(resolvedTarget)) {
            throw new Error(`Lint target does not exist: ${resolvedTarget}`);
          }
          const stat = fs.statSync(resolvedTarget);
          if (stat.isFile()) {
            reports = [lintSkillFile(resolvedTarget)];
          } else if (
            stat.isDirectory() &&
            fs.existsSync(path.join(resolvedTarget, 'SKILL.md'))
          ) {
            if (
              fs.existsSync(path.join(resolvedTarget, 'meta.json')) ||
              fs.existsSync(path.join(resolvedTarget, 'eval.json'))
            ) {
              reports = [lintSkill(loadSkillDir(resolvedTarget))];
            } else {
              reports = [lintSkillFile(path.join(resolvedTarget, 'SKILL.md'))];
            }
          } else if (stat.isDirectory()) {
            const skills = loadRegistry(resolvedTarget);
            reports = skills.map((s) => lintSkill(s));
          }
        }

        if (useJson) {
          io.stdout(JSON.stringify(reports, null, 2));
        } else {
          io.stdout(renderLintReportsTable(reports, { color: colorOpt, strict }));
        }

        const totalErrors = reports.reduce((acc, r) => acc + r.errorCount, 0);
        const totalWarnings = reports.reduce((acc, r) => acc + r.warningCount, 0);
        const ok = totalErrors === 0 && (!strict || totalWarnings === 0);
        return ok ? 0 : 1;
      }

      case 'eval': {
        const filterSkillId = positionals[1];
        const strict = getBoolFlag(flags, 'strict');
        const svgOut = getStringFlag(flags, 'svg');
        const htmlOut = getStringFlag(flags, 'html');

        const skills = loadRegistry(registryDir);
        const report = evaluateCrate(skills, filterSkillId);

        if (svgOut) {
          const resolvedSvg = path.resolve(svgOut);
          fs.mkdirSync(path.dirname(resolvedSvg), { recursive: true });
          fs.writeFileSync(resolvedSvg, renderSvgScorecard(report), 'utf8');
        }

        if (htmlOut) {
          const resolvedHtml = path.resolve(htmlOut);
          fs.mkdirSync(path.dirname(resolvedHtml), { recursive: true });
          const catalogSkills = filterSkillId
            ? skills.filter((s) => s.id === filterSkillId)
            : skills;
          fs.writeFileSync(resolvedHtml, renderHtmlCatalog(catalogSkills, report), 'utf8');
        }

        if (useJson) {
          io.stdout(JSON.stringify(report, null, 2));
        } else if (useMarkdown) {
          io.stdout(renderMarkdownEvalReport(report));
        } else {
          io.stdout(renderEvalReportTable(report, { color: colorOpt }));
        }

        const strictFail = strict && (!report.allPassed || report.meanF1 < 0.8);
        const securityFail = report.securityPassRate < 1;
        return strictFail || securityFail ? 1 : 0;
      }

      case 'new': {
        const newId = positionals[1];
        if (!newId) {
          throw new Error('Usage: skill-crate new <skill-id> [--registry <dir>]');
        }
        const scaffolded = scaffoldNewSkill(newId, registryDir);
        if (useJson) {
          io.stdout(JSON.stringify(scaffolded, null, 2));
        } else {
          io.stdout(
            [
              `Scaffolded new skill "${scaffolded.skillId}" in ${scaffolded.skillDir}:`,
              ...scaffolded.filesCreated.map((f) => `  - ${f}`),
            ].join('\n'),
          );
        }
        return 0;
      }

      default:
        io.stderr(`Unknown command "${command}". Run "skill-crate --help" for usage.`);
        return 1;
    }
  } catch (err) {
    io.stderr(`Error: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

function isDirectExecution(): boolean {
  const argv1 = process.argv[1];
  if (!argv1) {
    return false;
  }
  try {
    const thisFile = fs.realpathSync(fileURLToPath(import.meta.url));
    const entryFile = fs.realpathSync(path.resolve(argv1));
    return thisFile === entryFile;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  runCli(process.argv.slice(2)).then(
    (code) => {
      process.exitCode = code;
    },
    (err) => {
      process.stderr.write(
        `Fatal error: ${err instanceof Error ? err.message : String(err)}\n`,
      );
      process.exitCode = 1;
    },
  );
}
