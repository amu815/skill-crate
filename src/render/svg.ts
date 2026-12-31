import { PACKAGE_VERSION, type CrateEvalReport } from '../types.js';

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateSvgLabel(text: string, maxChars: number): string {
  if (text.length <= maxChars) {
    return text;
  }
  return text.slice(0, Math.max(1, maxChars - 2)) + '..';
}

/**
 * Generates a self-contained, zero-dependency 860x400 dark-mode SVG scorecard.
 * All coordinates and string lengths are strictly bounded so zero `<rect>` or `<text>`
 * elements overlap or exceed the `860x400` viewport.
 */
export function renderSvgScorecard(report: CrateEvalReport): string {
  const width = 860;
  const height = 400;

  const statusText = report.allPassed ? 'ALL CHECKS PASSED' : 'ATTENTION REQUIRED';
  const statusBg = report.allPassed ? '#064e3b' : '#7f1d1d';
  const statusStroke = report.allPassed ? '#10b981' : '#ef4444';
  const statusFg = report.allPassed ? '#6ee7b7' : '#fca5a5';

  const kpis: readonly { label: string; value: string; accent: string }[] = [
    {
      label: 'SKILLS AUDITED',
      value: `${report.passedSkills} / ${report.totalSkills}`,
      accent: '#38bdf8',
    },
    {
      label: 'AVG TOKENS',
      value: `${report.avgTokens} tok`,
      accent: '#a78bfa',
    },
    {
      label: 'SECURITY AUDIT',
      value: `${Math.round(report.securityPassRate * 100)}% PASS`,
      accent: report.securityPassRate === 1 ? '#34d399' : '#f87171',
    },
    {
      label: 'MEAN TRIGGER F1',
      value: `${(report.meanF1 * 100).toFixed(1)}%`,
      accent: '#fbbf24',
    },
  ];

  const kpiElements: string[] = [];
  for (let i = 0; i < kpis.length; i++) {
    const kpi = kpis[i];
    if (!kpi) {
      continue;
    }
    const cardX = 28 + i * 204;
    kpiElements.push(
      `  <rect x="${cardX}" y="50" width="192" height="62" rx="8" fill="#111827" stroke="#1f2937" stroke-width="1" />`,
      `  <text x="${cardX + 14}" y="69" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="600">${escapeXml(kpi.label)}</text>`,
      `  <text x="${cardX + 14}" y="98" fill="${kpi.accent}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="20" font-weight="700">${escapeXml(truncateSvgLabel(kpi.value, 11))}</text>`,
    );
  }

  const maxRows = 12;
  const hasOverflow = report.results.length > maxRows;
  const visibleResults = hasOverflow
    ? report.results.slice(0, maxRows - 1)
    : report.results.slice(0, maxRows);

  const rowElements: string[] = [];
  for (let idx = 0; idx < visibleResults.length; idx++) {
    const r = visibleResults[idx];
    if (!r) {
      continue;
    }
    const rowY = 165 + idx * 17;
    const barY = rowY - 7;
    const barWidth = Math.max(2, Math.min(184, Math.round(r.f1 * 184)));
    const barColor = r.f1 >= 0.85 ? '#10b981' : r.f1 >= 0.7 ? '#f59e0b' : '#ef4444';
    const secLabel = r.securityPassed ? 'PASS' : 'FAIL';
    const secColor = r.securityPassed ? '#34d399' : '#f87171';

    rowElements.push(
      `  <text x="44" y="${rowY}" fill="#e2e8f0" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">${escapeXml(truncateSvgLabel(r.skillId, 28))}</text>`,
      `  <text x="264" y="${rowY}" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">${escapeXml(truncateSvgLabel(r.pack, 8))}</text>`,
      `  <text x="344" y="${rowY}" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">${escapeXml(`${r.totalTokens}t`)}</text>`,
      `  <rect x="434" y="${barY}" width="184" height="7" rx="3.5" fill="#1e293b" />`,
      `  <rect x="434" y="${barY}" width="${barWidth}" height="7" rx="3.5" fill="${barColor}" />`,
      `  <text x="636" y="${rowY}" fill="#f8fafc" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="600">${escapeXml(`${(r.f1 * 100).toFixed(1)}%`)}</text>`,
      `  <text x="700" y="${rowY}" fill="#cbd5e1" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">${escapeXml(`${r.qualityScore}/100`)}</text>`,
      `  <text x="764" y="${rowY}" fill="${secColor}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">${secLabel}</text>`,
    );
  }

  if (hasOverflow) {
    const extraCount = report.results.length - visibleResults.length;
    const overflowY = 165 + (maxRows - 1) * 17;
    rowElements.push(
      `  <text x="44" y="${overflowY}" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">+ ${extraCount} additional skill(s) audited in crate report</text>`,
    );
  } else if (report.results.length === 0) {
    rowElements.push(
      `  <text x="44" y="182" fill="#94a3b8" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">No skills evaluated.</text>`,
    );
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="skill-crate evaluation scorecard">`,
    `  <rect x="0" y="0" width="${width}" height="${height}" rx="14" fill="#0b0f19" />`,
    `  <rect x="1" y="1" width="${width - 2}" height="${height - 2}" rx="13" fill="none" stroke="#1e293b" stroke-width="2" />`,
    `  <text x="28" y="32" fill="#f8fafc" font-family="system-ui, -apple-system, Segoe UI, Roboto, sans-serif" font-size="17" font-weight="700">skill-crate — Security &amp; Trigger Eval Scorecard</text>`,
    `  <rect x="664" y="14" width="168" height="26" rx="13" fill="${statusBg}" stroke="${statusStroke}" stroke-width="1" />`,
    `  <text x="748" y="31" fill="${statusFg}" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700" text-anchor="middle">${escapeXml(statusText)}</text>`,
    ...kpiElements,
    `  <rect x="28" y="122" width="804" height="248" rx="10" fill="#0f172a" stroke="#1e293b" stroke-width="1" />`,
    `  <text x="44" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">SKILL</text>`,
    `  <text x="264" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">PACK</text>`,
    `  <text x="344" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">TOKENS</text>`,
    `  <text x="434" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">TRIGGER F1</text>`,
    `  <text x="636" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">F1</text>`,
    `  <text x="700" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">SCORE</text>`,
    `  <text x="764" y="141" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" font-weight="700">SECURITY</text>`,
    `  <line x1="40" y1="149" x2="820" y2="149" stroke="#1e293b" stroke-width="1" />`,
    ...rowElements,
    `  <text x="28" y="387" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10">Offline security lint + deterministic BM25 cross-skill trigger evaluation</text>`,
    `  <text x="832" y="387" fill="#64748b" font-family="ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="10" text-anchor="end">skill-crate v${escapeXml(PACKAGE_VERSION)}</text>`,
    `</svg>`,
    '',
  ].join('\n');
}
