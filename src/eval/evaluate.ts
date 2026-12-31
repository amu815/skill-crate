import { lintSkill } from '../linter/lint.js';
import { SkillSearchIndex } from '../search/bm25.js';
import {
  PACKAGE_VERSION,
  type CrateEvalReport,
  type LoadedSkill,
  type PromptTriggerOutcome,
  type SkillEvalResult,
} from '../types.js';

const MIN_ACTIVATION_SCORE = 1.4;
const CLOSE_TOP2_RATIO = 0.72;

/**
 * Evaluates trigger precision, recall, F1, structural heading/keyword compliance,
 * and security/budget lint health across the entire skill crate.
 */
export function evaluateCrate(skills: LoadedSkill[], filterId?: string): CrateEvalReport {
  const targetSkills = filterId ? skills.filter((s) => s.id === filterId) : skills;
  if (filterId && targetSkills.length === 0) {
    throw new Error(`Skill "${filterId}" not found in registry.`);
  }

  // Always index the FULL crate so cross-skill ranking competition is authentic
  const searchIndex = new SkillSearchIndex(skills);
  const results: SkillEvalResult[] = [];

  for (const skill of targetSkills) {
    const lintReport = lintSkill(skill);
    const outcomes: PromptTriggerOutcome[] = [];

    let shouldTriggerHits = 0;
    let top1Hits = 0;
    for (const prompt of skill.evalSpec.shouldTrigger) {
      const hits = searchIndex.search(prompt, { limit: Math.max(10, skills.length) });
      const topHit = hits[0];
      const topSkillId = topHit ? topHit.skill.id : null;
      const topScore = topHit ? topHit.score : 0;

      const idx = hits.findIndex((h) => h.skill.id === skill.id);
      const rank = idx >= 0 ? idx + 1 : null;
      const score = idx >= 0 ? (hits[idx]?.score ?? 0) : 0;

      const isTop1 = rank === 1 && score >= MIN_ACTIVATION_SCORE;
      const isCloseTop2 =
        rank === 2 &&
        score >= MIN_ACTIVATION_SCORE &&
        topScore > 0 &&
        score >= topScore * CLOSE_TOP2_RATIO;

      const passed = isTop1 || isCloseTop2;
      if (isTop1) {
        top1Hits++;
      }
      if (passed) {
        shouldTriggerHits++;
      }

      outcomes.push({
        prompt,
        expectedTrigger: true,
        passed,
        rank,
        score,
        topSkillId,
        topScore,
      });
    }

    let falseTriggers = 0;
    for (const prompt of skill.evalSpec.shouldNotTrigger) {
      const hits = searchIndex.search(prompt, { limit: Math.max(10, skills.length) });
      const topHit = hits[0];
      const topSkillId = topHit ? topHit.skill.id : null;
      const topScore = topHit ? topHit.score : 0;

      const idx = hits.findIndex((h) => h.skill.id === skill.id);
      const rank = idx >= 0 ? idx + 1 : null;
      const score = idx >= 0 ? (hits[idx]?.score ?? 0) : 0;

      const falselyTriggered = rank === 1 && score >= MIN_ACTIVATION_SCORE;
      if (falselyTriggered) {
        falseTriggers++;
      }

      outcomes.push({
        prompt,
        expectedTrigger: false,
        passed: !falselyTriggered,
        rank,
        score,
        topSkillId,
        topScore,
      });
    }

    const shouldTriggerTotal = skill.evalSpec.shouldTrigger.length;
    const shouldNotTriggerTotal = skill.evalSpec.shouldNotTrigger.length;

    const recall =
      shouldTriggerTotal > 0 ? shouldTriggerHits / shouldTriggerTotal : 1;
    const precision =
      shouldTriggerHits + falseTriggers > 0
        ? shouldTriggerHits / (shouldTriggerHits + falseTriggers)
        : falseTriggers === 0 && shouldTriggerTotal === 0
          ? 1
          : 0;
    const f1 =
      precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;

    // Check requiredHeadings and requiredKeywords against SKILL.md
    const normalizedHeadings = skill.headings.map((h) =>
      h.toLowerCase().replace(/\s+/g, ' ').trim(),
    );
    const missingHeadings: string[] = [];
    for (const reqHeading of skill.evalSpec.requiredHeadings) {
      const needle = reqHeading.toLowerCase().replace(/\s+/g, ' ').trim();
      if (!normalizedHeadings.some((h) => h.includes(needle))) {
        missingHeadings.push(reqHeading);
      }
    }

    const lowerContent = skill.rawContent.toLowerCase();
    const missingKeywords: string[] = [];
    for (const reqKeyword of skill.evalSpec.requiredKeywords) {
      const needle = reqKeyword.toLowerCase().trim();
      if (needle && !lowerContent.includes(needle)) {
        missingKeywords.push(reqKeyword);
      }
    }

    const structurePass = missingHeadings.length === 0 && missingKeywords.length === 0;

    // Composite 0..100 quality score: 55% trigger F1 + 15% structural checks + 30% lintScore
    const structurePoints = structurePass
      ? 15
      : Math.max(0, 15 - (missingHeadings.length + missingKeywords.length) * 5);
    const rawQuality = Math.round(f1 * 55 + structurePoints + lintReport.lintScore * 0.3);
    const qualityScore = lintReport.securityPassed
      ? Math.max(0, Math.min(100, rawQuality))
      : Math.min(35, Math.max(0, rawQuality));

    const passed =
      lintReport.passed &&
      lintReport.securityPassed &&
      structurePass &&
      f1 >= 0.75;

    results.push({
      skillId: skill.id,
      title: skill.meta.title,
      category: skill.meta.category,
      pack: skill.meta.pack,
      totalTokens: skill.totalTokens,
      bodyTokens: skill.bodyTokens,
      shouldTriggerTotal,
      shouldTriggerHits,
      top1Hits,
      shouldNotTriggerTotal,
      falseTriggers,
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
      missingHeadings,
      missingKeywords,
      structurePass,
      lintPassed: lintReport.passed,
      securityPassed: lintReport.securityPassed,
      lintScore: lintReport.lintScore,
      qualityScore,
      passed,
      outcomes,
    });
  }

  const totalSkills = results.length;
  const passedSkills = results.filter((r) => r.passed).length;
  const sum = (fn: (r: SkillEvalResult) => number): number =>
    results.reduce((acc, item) => acc + fn(item), 0);

  const avgTokens = totalSkills > 0 ? Math.round(sum((r) => r.totalTokens) / totalSkills) : 0;
  const avgBodyTokens =
    totalSkills > 0 ? Math.round(sum((r) => r.bodyTokens) / totalSkills) : 0;
  const securityPassRate =
    totalSkills > 0
      ? Number((results.filter((r) => r.securityPassed).length / totalSkills).toFixed(4))
      : 1;
  const structurePassRate =
    totalSkills > 0
      ? Number((results.filter((r) => r.structurePass).length / totalSkills).toFixed(4))
      : 1;
  const meanPrecision =
    totalSkills > 0 ? Number((sum((r) => r.precision) / totalSkills).toFixed(4)) : 0;
  const meanRecall =
    totalSkills > 0 ? Number((sum((r) => r.recall) / totalSkills).toFixed(4)) : 0;
  const meanF1 =
    totalSkills > 0 ? Number((sum((r) => r.f1) / totalSkills).toFixed(4)) : 0;
  const meanQualityScore =
    totalSkills > 0 ? Math.round(sum((r) => r.qualityScore) / totalSkills) : 0;

  return {
    version: PACKAGE_VERSION,
    evaluatedAt: new Date().toISOString(),
    totalSkills,
    passedSkills,
    allPassed: totalSkills > 0 && passedSkills === totalSkills,
    avgTokens,
    avgBodyTokens,
    securityPassRate,
    structurePassRate,
    meanPrecision,
    meanRecall,
    meanF1,
    meanQualityScore,
    results,
  };
}
