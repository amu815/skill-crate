import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import { describe, it } from 'node:test';
import { evaluateCrate } from '../eval/evaluate.js';
import { lintSkill } from '../linter/lint.js';
import { loadRegistry } from '../registry/loader.js';
import { renderHtmlCatalog } from '../render/html.js';
import {
  renderMarkdownEvalReport,
  renderMarkdownSkillList,
} from '../render/markdown.js';
import { renderSvgScorecard } from '../render/svg.js';
import {
  renderEvalReportTable,
  renderLintReportsTable,
  renderSkillListTable,
} from '../render/terminal.js';
import type { CrateEvalReport, SkillEvalResult } from '../types.js';
import { createSampleRegistry, writeFixtureSkill } from './fixtures.js';

interface Box {
  label: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function unescapeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function verifySvgGeometry(svg: string): void {
  assert.match(svg, /width="860"\s+height="400"\s+viewBox="0 0 860 400"/);

  // 1. Verify every <rect> lies strictly within 0..860 x 0..400
  const rectRe = /<rect\b([^>]*)\/>/g;
  let rectMatch: RegExpExecArray | null;
  let rectCount = 0;
  while ((rectMatch = rectRe.exec(svg)) !== null) {
    rectCount++;
    const attrs = rectMatch[1] ?? '';
    const x = Number(/\bx="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');
    const y = Number(/\by="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');
    const w = Number(/\bwidth="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');
    const h = Number(/\bheight="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');

    assert.ok(x >= 0 && y >= 0, `rect negative origin (${x}, ${y})`);
    assert.ok(x + w <= 860, `rect exceeds width 860: x=${x}, w=${w}`);
    assert.ok(y + h <= 400, `rect exceeds height 400: y=${y}, h=${h}`);
  }
  assert.ok(rectCount >= 6);

  // 2. Verify every <text> bounding box lies strictly within 0..860 x 0..400 and ZERO pairs overlap
  const textRe = /<text\b([^>]*)>([\s\S]*?)<\/text>/g;
  const textBoxes: Box[] = [];
  let textMatch: RegExpExecArray | null;

  while ((textMatch = textRe.exec(svg)) !== null) {
    const attrs = textMatch[1] ?? '';
    const rawInner = unescapeXmlEntities(textMatch[2] ?? '');
    const x = Number(/\bx="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');
    const y = Number(/\by="([0-9.]+)"/.exec(attrs)?.[1] ?? '0');
    const fontSize = Number(/\bfont-size="([0-9.]+)"/.exec(attrs)?.[1] ?? '10');
    const anchor = /\btext-anchor="([a-z]+)"/.exec(attrs)?.[1] ?? 'start';

    const estWidth = rawInner.length * fontSize * 0.6;
    const estAscent = fontSize * 0.85;
    const estDescent = fontSize * 0.2;

    let x1 = x;
    if (anchor === 'middle') {
      x1 = x - estWidth / 2;
    } else if (anchor === 'end') {
      x1 = x - estWidth;
    }
    const x2 = x1 + estWidth;
    const y1 = y - estAscent;
    const y2 = y + estDescent;

    assert.ok(
      x1 >= 0 && x2 <= 860 && y1 >= 0 && y2 <= 400,
      `SVG text "${rawInner}" out of 860x400 bounds: [${x1.toFixed(1)}, ${y1.toFixed(1)}, ${x2.toFixed(1)}, ${y2.toFixed(1)}]`,
    );

    textBoxes.push({ label: rawInner, x1, y1, x2, y2 });
  }

  assert.ok(textBoxes.length >= 12);

  for (let i = 0; i < textBoxes.length; i++) {
    for (let j = i + 1; j < textBoxes.length; j++) {
      const a = textBoxes[i];
      const b = textBoxes[j];
      if (!a || !b) {
        continue;
      }
      const overlapsX = a.x1 < b.x2 && a.x2 > b.x1;
      const overlapsY = a.y1 < b.y2 && a.y2 > b.y1;
      assert.equal(
        overlapsX && overlapsY,
        false,
        `SVG text overlap between "${a.label}" and "${b.label}"`,
      );
    }
  }
}

describe('terminal, markdown, XSS-safe offline HTML, and bounds-verified SVG renderers', () => {
  it('renders NO_COLOR-safe terminal tables and valid GFM Markdown scorecards', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const skills = loadRegistry(regDir);
    const lintReports = skills.map((s) => lintSkill(s));
    const evalReport = evaluateCrate(skills);

    const noColorList = renderSkillListTable(skills, { color: false });
    assert.equal(noColorList.includes('\x1b['), false);
    assert.ok(noColorList.includes('postgres-safe-migration'));

    const coloredEval = renderEvalReportTable(evalReport, { color: true });
    assert.equal(coloredEval.includes('\x1b['), true);

    const noColorLint = renderLintReportsTable(lintReports, { color: false });
    assert.equal(noColorLint.includes('\x1b['), false);

    const mdList = renderMarkdownSkillList(skills);
    assert.ok(mdList.includes('| `pr-diff-review` |'));

    const mdEval = renderMarkdownEvalReport(evalReport);
    assert.ok(mdEval.includes('## `skill-crate` Security & Deterministic Trigger Evaluation Scorecard'));
    assert.ok(mdEval.includes('| `react-a11y-audit` |'));
  });

  it('renders a 100% offline zero-CDN HTML catalog and escapes all XSS payloads', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    writeFixtureSkill(regDir, {
      meta: {
        id: 'xss-probe-skill',
        title: 'XSS <script>alert("title")</script> Probe',
        category: 'ops',
        pack: 'ops',
        tags: ['"><img src=x onerror=alert(1)>', 'ops'],
        agents: ['claude'],
        version: '0.1.0',
        author: 'amu815',
        summary: '</script><script>alert("summary")</script>',
      },
      description: 'Use when testing HTML catalog XSS escaping.',
      body: `# Probe\n\n## Workflow\n\n1. Test </script><svg onload=alert(9)> escaping.\n2. Confirm safe output.\n\n## Guardrails\n\n- Keep safe.\n`,
      evalSpec: {
        skillId: 'xss-probe-skill',
        shouldTrigger: ['Test HTML catalog XSS escaping'],
        shouldNotTrigger: ['Write PostgreSQL ALTER TABLE migrations'],
        requiredHeadings: ['Workflow', 'Guardrails'],
        requiredKeywords: ['escaping'],
      },
    });

    const skills = loadRegistry(regDir);
    const evalReport = evaluateCrate(skills);
    const html = renderHtmlCatalog(skills, evalReport);

    // Zero external CDN / network asset URLs
    assert.equal(/https?:\/\//i.test(html), false, 'HTML catalog must have zero external URLs');

    // Zero unescaped XSS breakouts
    assert.equal(html.includes('<script>alert('), false);
    assert.equal(html.includes('<img src=x'), false);
    assert.equal(html.includes('<svg onload='), false);

    // Interactive catalog features present
    assert.ok(html.includes('npx skill-crate add postgres-safe-migration --to claude'));
    assert.ok(html.includes('Total Skills'));
    assert.ok(html.includes('Mean Trigger F1'));
    assert.ok(html.includes('data-filter-cat="database"'));
    assert.ok(html.includes('data-filter-pack="quality"'));
  });

  it('mathematically verifies zero overlaps and 860x400 bounds on SVG scorecards for 0, 4, 12, and 18 skills', (t) => {
    const regDir = createSampleRegistry();
    t.after(() => fs.rmSync(regDir, { recursive: true, force: true }));

    const skills = loadRegistry(regDir);
    const report4 = evaluateCrate(skills);
    verifySvgGeometry(renderSvgScorecard(report4));

    // Empty crate report
    const report0: CrateEvalReport = {
      ...report4,
      totalSkills: 0,
      passedSkills: 0,
      results: [],
    };
    verifySvgGeometry(renderSvgScorecard(report0));

    // 12-skill report (exact full crate size)
    const sampleResult = report4.results[0] as SkillEvalResult;
    const results12: SkillEvalResult[] = Array.from({ length: 12 }, (_, idx) => ({
      ...sampleResult,
      skillId: `engineering-domain-skill-${idx + 1}`,
      f1: 0.92,
      qualityScore: 96,
    }));
    verifySvgGeometry(
      renderSvgScorecard({
        ...report4,
        totalSkills: 12,
        passedSkills: 12,
        results: results12,
      }),
    );

    // 18-skill report (overflow row handling)
    const results18: SkillEvalResult[] = Array.from({ length: 18 }, (_, idx) => ({
      ...sampleResult,
      skillId: `very-long-skill-identifier-name-number-${idx + 1}`,
      f1: 0.88,
      qualityScore: 94,
    }));
    verifySvgGeometry(
      renderSvgScorecard({
        ...report4,
        totalSkills: 18,
        passedSkills: 18,
        results: results18,
      }),
    );
  });
});
