import type { CrateEvalReport, LoadedSkill } from '../types.js';

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function renderMarkdownSkillList(skills: LoadedSkill[]): string {
  const lines: string[] = [
    '| Skill ID | Title | Category | Pack | Tokens | Agents | Summary |',
    '| :--- | :--- | :--- | :--- | ---: | :--- | :--- |',
  ];

  for (const s of skills) {
    lines.push(
      `| \`${escapeMdCell(s.id)}\` | ${escapeMdCell(s.meta.title)} | \`${escapeMdCell(s.meta.category)}\` | \`pack:${escapeMdCell(s.meta.pack)}\` | ${s.totalTokens} | ${escapeMdCell(s.meta.agents.join(', '))} | ${escapeMdCell(s.meta.summary)} |`,
    );
  }

  return lines.join('\n');
}

export function renderMarkdownEvalReport(report: CrateEvalReport): string {
  const lines: string[] = [
    '## `skill-crate` Security & Deterministic Trigger Evaluation Scorecard',
    '',
    '| Metric | Value |',
    '| :--- | :--- |',
    `| **Skills Audited** | ${report.passedSkills} / ${report.totalSkills} passed |`,
    `| **Mean Trigger F1** | ${(report.meanF1 * 100).toFixed(1)}% (Precision ${(report.meanPrecision * 100).toFixed(1)}% / Recall ${(report.meanRecall * 100).toFixed(1)}%) |`,
    `| **Average Token Footprint** | ${report.avgTokens} total (${report.avgBodyTokens} body / 1,200 max) |`,
    `| **Security Audit Pass Rate** | ${(report.securityPassRate * 100).toFixed(0)}% |`,
    `| **Mean Composite Quality** | ${report.meanQualityScore} / 100 |`,
    '',
    '| Skill | Category | Pack | Tokens | Precision | Recall | F1 | Structure | Security | Quality |',
    '| :--- | :--- | :--- | ---: | ---: | ---: | ---: | :---: | :---: | ---: |',
  ];

  for (const r of report.results) {
    lines.push(
      `| \`${escapeMdCell(r.skillId)}\` | \`${escapeMdCell(r.category)}\` | \`pack:${escapeMdCell(r.pack)}\` | ${r.totalTokens} | ${(r.precision * 100).toFixed(0)}% | ${(r.recall * 100).toFixed(0)}% | **${(r.f1 * 100).toFixed(1)}%** | ${r.structurePass ? 'PASS' : 'FAIL'} | ${r.securityPassed ? 'PASS' : 'FAIL'} | ${r.qualityScore}/100 |`,
    );
  }

  return lines.join('\n');
}
