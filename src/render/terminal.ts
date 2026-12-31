import type { InstallResult, StatusReport } from '../installer/install.js';
import type { SearchHit } from '../search/bm25.js';
import type { CrateEvalReport, LintReport, LoadedSkill } from '../types.js';

export interface TerminalRenderOptions {
  color?: boolean;
}

// eslint-disable-next-line no-control-regex
const ANSI_ESCAPE_RE = /\x1b\[[0-9;]*m/g;

export function shouldUseColor(explicit?: boolean): boolean {
  if (explicit !== undefined) {
    return explicit;
  }
  if (process.env['NO_COLOR'] !== undefined) {
    return false;
  }
  return Boolean(process.stdout.isTTY);
}

interface Palette {
  bold: (s: string) => string;
  dim: (s: string) => string;
  green: (s: string) => string;
  red: (s: string) => string;
  yellow: (s: string) => string;
  cyan: (s: string) => string;
  magenta: (s: string) => string;
}

function createPalette(useColor: boolean): Palette {
  if (!useColor) {
    const id = (s: string): string => s;
    return { bold: id, dim: id, green: id, red: id, yellow: id, cyan: id, magenta: id };
  }
  const wrap =
    (open: string, close = '\x1b[0m') =>
    (s: string): string =>
      `${open}${s}${close}`;
  return {
    bold: wrap('\x1b[1m'),
    dim: wrap('\x1b[2m'),
    green: wrap('\x1b[32m'),
    red: wrap('\x1b[31m'),
    yellow: wrap('\x1b[33m'),
    cyan: wrap('\x1b[36m'),
    magenta: wrap('\x1b[35m'),
  };
}

function visibleLength(str: string): number {
  return str.replace(ANSI_ESCAPE_RE, '').length;
}

function padEndVisible(str: string, width: number): string {
  const diff = width - visibleLength(str);
  return diff > 0 ? str + ' '.repeat(diff) : str;
}

function truncateText(str: string, maxLen: number): string {
  if (str.length <= maxLen) {
    return str;
  }
  return str.slice(0, Math.max(1, maxLen - 1)) + '…';
}

function formatTable(headers: string[], rows: string[][], p: Palette): string {
  const widths = headers.map((h, colIdx) => {
    let maxW = visibleLength(h);
    for (const row of rows) {
      const cell = row[colIdx] ?? '';
      const len = visibleLength(cell);
      if (len > maxW) {
        maxW = len;
      }
    }
    return maxW;
  });

  const headerLine = headers
    .map((h, idx) => p.bold(padEndVisible(h, widths[idx] ?? h.length)))
    .join('  ');
  const dividerLine = widths.map((w) => p.dim('─'.repeat(w))).join('  ');
  const bodyLines = rows.map((row) =>
    headers
      .map((_, idx) => padEndVisible(row[idx] ?? '', widths[idx] ?? 0))
      .join('  '),
  );

  return [headerLine, dividerLine, ...bodyLines].join('\n');
}

export function renderSkillListTable(
  skills: LoadedSkill[],
  options?: TerminalRenderOptions,
): string {
  const p = createPalette(shouldUseColor(options?.color));
  if (skills.length === 0) {
    return p.yellow('No skills matched the specified filters.');
  }

  const rows = skills.map((s) => [
    p.cyan(s.id),
    s.meta.category,
    `pack:${s.meta.pack}`,
    `${s.totalTokens}`,
    s.meta.agents.join(','),
    truncateText(s.meta.summary || s.frontmatter?.description || '', 54),
  ]);

  const header = `${p.bold('skill-crate')} ${p.dim(`(${skills.length} skills)`)}`;
  return `${header}\n\n${formatTable(['ID', 'CATEGORY', 'PACK', 'TOKENS', 'AGENTS', 'SUMMARY'], rows, p)}`;
}

export function renderSearchResultsTable(
  query: string,
  hits: SearchHit[],
  options?: TerminalRenderOptions,
): string {
  const p = createPalette(shouldUseColor(options?.color));
  if (hits.length === 0) {
    return p.yellow(`No skills matched query "${query}".`);
  }

  const rows = hits.map((hit, idx) => [
    p.dim(`#${idx + 1}`),
    p.cyan(hit.skill.id),
    p.green(hit.score.toFixed(2)),
    hit.skill.meta.category,
    `${hit.skill.totalTokens}`,
    truncateText(hit.skill.meta.summary || hit.skill.frontmatter?.description || '', 52),
  ]);

  const title = `${p.bold('Search results')} for ${p.magenta(`"${query}"`)} ${p.dim(`(${hits.length} matched)`)}`;
  return `${title}\n\n${formatTable(['RANK', 'SKILL', 'SCORE', 'CATEGORY', 'TOKENS', 'SUMMARY'], rows, p)}`;
}

export function renderLintReportsTable(
  reports: LintReport[],
  options?: TerminalRenderOptions & { strict?: boolean },
): string {
  const p = createPalette(shouldUseColor(options?.color));
  if (reports.length === 0) {
    return p.yellow('No SKILL.md files found to lint.');
  }

  const strict = Boolean(options?.strict);
  const rows = reports.map((r) => {
    const ok = r.errorCount === 0 && (!strict || r.warningCount === 0);
    const statusCell = ok ? p.green('PASS') : p.red('FAIL');
    const secCell = r.securityPassed ? p.green('CLEAN') : p.red('ALERT');
    return [
      p.cyan(r.skillId),
      statusCell,
      secCell,
      `${r.lintScore}/100`,
      `${r.bodyTokens}/1200`,
      `${r.errorCount} err, ${r.warningCount} warn`,
    ];
  });

  const sections: string[] = [
    formatTable(['SKILL', 'STATUS', 'SECURITY', 'SCORE', 'BODY TOKENS', 'ISSUES'], rows, p),
  ];

  const withIssues = reports.filter((r) => r.issues.length > 0);
  if (withIssues.length > 0) {
    const detailLines: string[] = [''];
    for (const rep of withIssues) {
      detailLines.push(p.bold(`${rep.skillId} (${rep.filePath}):`));
      for (const issue of rep.issues) {
        const badge =
          issue.severity === 'error' ? p.red('ERROR') : p.yellow('WARN ');
        const loc = issue.line !== undefined ? p.dim(` [line ${issue.line}]`) : '';
        detailLines.push(`  ${badge} ${p.magenta(issue.ruleId)}${loc}: ${issue.message}`);
      }
    }
    sections.push(detailLines.join('\n'));
  }

  const totalErrors = reports.reduce((acc, r) => acc + r.errorCount, 0);
  const totalWarnings = reports.reduce((acc, r) => acc + r.warningCount, 0);
  const overallOk = totalErrors === 0 && (!strict || totalWarnings === 0);
  sections.push(
    `\n${overallOk ? p.green('Lint passed') : p.red('Lint failed')}: ${reports.length} audited, ${totalErrors} error(s), ${totalWarnings} warning(s).`,
  );

  return sections.join('\n');
}

export function renderEvalReportTable(
  report: CrateEvalReport,
  options?: TerminalRenderOptions,
): string {
  const p = createPalette(shouldUseColor(options?.color));
  if (report.results.length === 0) {
    return p.yellow('No skills found to evaluate.');
  }

  const rows = report.results.map((r) => [
    p.cyan(r.skillId),
    `pack:${r.pack}`,
    `${(r.precision * 100).toFixed(0)}%`,
    `${(r.recall * 100).toFixed(0)}%`,
    r.f1 >= 0.85 ? p.green(`${(r.f1 * 100).toFixed(1)}%`) : p.yellow(`${(r.f1 * 100).toFixed(1)}%`),
    `${r.totalTokens}`,
    r.structurePass ? p.green('OK') : p.red('MISS'),
    r.securityPassed ? p.green('PASS') : p.red('FAIL'),
    `${r.qualityScore}/100`,
    r.passed ? p.green('PASS') : p.red('FAIL'),
  ]);

  const table = formatTable(
    ['SKILL', 'PACK', 'PREC', 'RECALL', 'F1', 'TOKENS', 'STRUCT', 'SEC', 'QUALITY', 'STATUS'],
    rows,
    p,
  );

  const summary = [
    '',
    p.bold('Crate Evaluation Summary:'),
    `  Skills Passed : ${report.passedSkills}/${report.totalSkills}`,
    `  Mean Trigger  : Precision ${(report.meanPrecision * 100).toFixed(1)}% | Recall ${(report.meanRecall * 100).toFixed(1)}% | F1 ${(report.meanF1 * 100).toFixed(1)}%`,
    `  Avg Tokens    : ${report.avgTokens} total (${report.avgBodyTokens} body)`,
    `  Security Pass : ${(report.securityPassRate * 100).toFixed(0)}%`,
    `  Mean Quality  : ${report.meanQualityScore}/100`,
  ].join('\n');

  return `${table}\n${summary}`;
}

export function renderInstallSummary(
  result: InstallResult,
  options?: TerminalRenderOptions,
): string {
  const p = createPalette(shouldUseColor(options?.color));
  const rows = result.installed.map((entry) => [
    p.cyan(entry.skillId),
    entry.agent,
    `${entry.tokens}`,
    entry.sha256.slice(0, 12),
    entry.relPath,
  ]);

  return [
    `${p.green('Installed')} ${result.installed.length} skill file(s):`,
    '',
    formatTable(['SKILL', 'AGENT', 'TOKENS', 'SHA-256', 'PATH'], rows, p),
    '',
    `${p.dim('Lockfile updated:')} ${result.lockFilePath}`,
  ].join('\n');
}

export function renderStatusTable(
  report: StatusReport,
  options?: TerminalRenderOptions,
): string {
  const p = createPalette(shouldUseColor(options?.color));
  if (!report.hasLockFile || report.entries.length === 0) {
    return p.yellow(`No installed skill lockfile entries found in ${report.rootDir}`);
  }

  const rows = report.entries.map((e) => {
    const statusLabel =
      e.status === 'OK'
        ? p.green('OK')
        : e.status === 'MODIFIED'
          ? p.yellow('MODIFIED')
          : p.red('MISSING');
    return [p.cyan(e.skillId), e.agent, statusLabel, `${e.tokens}`, e.relPath];
  });

  const footer = report.allHealthy
    ? p.green(`\nAll ${report.entries.length} installed skill file(s) match SHA-256 lockfile digests.`)
    : p.red('\nIntegrity drift detected: one or more installed skills were modified or deleted.');

  return `${formatTable(['SKILL', 'AGENT', 'STATUS', 'TOKENS', 'PATH'], rows, p)}${footer}`;
}
