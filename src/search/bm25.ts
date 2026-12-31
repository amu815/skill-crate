import type { LoadedSkill, SkillCategory, SkillPack } from '../types.js';

export interface SearchHit {
  skill: LoadedSkill;
  score: number;
  matchedTerms: string[];
}

export interface SearchOptions {
  category?: SkillCategory;
  pack?: SkillPack;
  limit?: number;
}

const STOPWORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'been',
  'being',
  'but',
  'by',
  'can',
  'could',
  'did',
  'do',
  'does',
  'for',
  'from',
  'get',
  'got',
  'had',
  'has',
  'have',
  'help',
  'how',
  'i',
  'if',
  'in',
  'into',
  'is',
  'it',
  'its',
  'just',
  'let',
  'like',
  'make',
  'me',
  'more',
  'my',
  'need',
  'new',
  'of',
  'on',
  'or',
  'our',
  'out',
  'please',
  'should',
  'so',
  'some',
  'than',
  'that',
  'the',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'to',
  'up',
  'us',
  'use',
  'used',
  'using',
  'very',
  'want',
  'was',
  'we',
  'were',
  'what',
  'when',
  'where',
  'which',
  'who',
  'why',
  'will',
  'with',
  'would',
  'you',
  'your',
]);

const PROTECTED_S_ENDINGS = new Set([
  'postgres',
  'redis',
  'status',
  'css',
  'xss',
  'cors',
  'tls',
  'dns',
  'aws',
  'k8s',
  'ops',
  'js',
  'ts',
  'nextjs',
  'nodejs',
  'express',
  'vitest',
  'cypress',
  'prometheus',
  'serverless',
  'access',
  'process',
  'address',
  'pass',
  'loss',
  'class',
  'glass',
  'bias',
  'alias',
  'canvas',
]);

/**
 * Deterministic technical English stemmer preserving short engineering acronyms.
 */
export function stemToken(raw: string): string {
  const token = raw.toLowerCase();
  if (token.length <= 3 || PROTECTED_S_ENDINGS.has(token) || /[0-9+]/.test(token)) {
    return token;
  }

  let w = token;

  if (w.endsWith('ibilities')) {
    return w.slice(0, -9) + 'ibil';
  }
  if (w.endsWith('ibility')) {
    return w.slice(0, -7) + 'ibil';
  }
  if (w.endsWith('abilities')) {
    return w.slice(0, -9) + 'abil';
  }
  if (w.endsWith('ability')) {
    return w.slice(0, -7) + 'abil';
  }
  if (w.endsWith('izations') || w.endsWith('isations')) {
    w = w.slice(0, -8) + 'ize';
  } else if (w.endsWith('ization') || w.endsWith('isation')) {
    w = w.slice(0, -7) + 'ize';
  }

  if (w.endsWith('ies') && w.length > 4) {
    return w.slice(0, -3) + 'y';
  }
  if (w.endsWith('iness') && w.length > 6) {
    return w.slice(0, -5) + 'y';
  }
  if (w.endsWith('ness') && w.length > 6) {
    w = w.slice(0, -4);
  }

  if (w.endsWith('ing') && w.length > 5) {
    const base = w.slice(0, -3);
    if (base.length >= 3 && base.charAt(base.length - 1) === base.charAt(base.length - 2)) {
      const ch = base.charAt(base.length - 1);
      if (!'lsz'.includes(ch)) {
        return base.slice(0, -1);
      }
    }
    return base;
  }

  if (w.endsWith('ed') && w.length > 4 && !w.endsWith('eed')) {
    const base = w.slice(0, -2);
    if (base.length >= 3 && base.charAt(base.length - 1) === base.charAt(base.length - 2)) {
      const ch = base.charAt(base.length - 1);
      if (!'lsz'.includes(ch)) {
        return base.slice(0, -1);
      }
    }
    return base;
  }

  if (w.endsWith('ments') && w.length > 6) {
    return w.slice(0, -1);
  }
  if (w.endsWith('tions') && w.length > 6) {
    return w.slice(0, -1);
  }
  if (
    w.endsWith('xes') ||
    w.endsWith('ches') ||
    w.endsWith('shes') ||
    w.endsWith('sses') ||
    w.endsWith('zes')
  ) {
    return w.slice(0, -2);
  }
  if (w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is') && w.length > 3) {
    return w.slice(0, -1);
  }

  return w;
}

/**
 * Splits camelCase, PascalCase, kebab-case, snake_case, and slash compounds
 * while preserving key engineering tokens like `n+1`, `k8s`, `a11y`, `e2e`, `oauth2`.
 */
export function tokenize(text: string): string[] {
  if (!text) {
    return [];
  }

  const results: string[] = [];
  const lowerCheck = text.toLowerCase();
  if (/\bn\s*\+\s*1\b/.test(lowerCheck)) {
    results.push('n+1');
  }

  const rawChunks = text.match(/[A-Za-z0-9]+(?:[-_/+][A-Za-z0-9]+)*/g);
  if (!rawChunks) {
    return results;
  }

  for (const chunk of rawChunks) {
    // Split hyphen / underscore / slash / plus parts
    const delimiterParts = chunk.split(/[-_/+]+/).filter(Boolean);

    if (delimiterParts.length > 1 && chunk.includes('-')) {
      const joinedKebab = delimiterParts.map((p) => p.toLowerCase()).join('-');
      if (joinedKebab.length >= 4 && joinedKebab.length <= 28) {
        results.push(joinedKebab);
      }
    }

    for (const part of delimiterParts) {
      // Split camelCase / PascalCase boundaries: `queryPlan` -> `query`, `Plan`; `HTMLParser` -> `HTML`, `Parser`
      const camelSplit = part
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
        .split(/\s+/)
        .filter(Boolean);

      if (camelSplit.length > 1) {
        const wholeLower = part.toLowerCase();
        if (!STOPWORDS.has(wholeLower) && wholeLower.length >= 3) {
          results.push(stemToken(wholeLower));
        }
      }

      for (const sub of camelSplit) {
        const lower = sub.toLowerCase();
        if (lower.length < 2 || STOPWORDS.has(lower)) {
          continue;
        }
        results.push(stemToken(lower));
      }
    }
  }

  return results;
}

const SYNONYM_CLUSTERS: readonly (readonly string[])[] = [
  ['pr', 'pull', 'request', 'diff', 'code-review'],
  ['postgres', 'postgresql', 'sql', 'psql', 'rdbms'],
  ['migration', 'ddl', 'alter', 'schema'],
  ['a11y', 'accessibility', 'accessible', 'wcag', 'aria', 'screen-reader'],
  ['adr', 'architecture', 'decision', 'tradeoff', 'rfc'],
  ['flaky', 'intermittent', 'nondeterministic', 'non-deterministic', 'race'],
  ['e2e', 'end-to-end', 'playwright', 'cypress'],
  ['incident', 'outage', 'sev1', 'sev2', 'postmortem', 'oncall', 'triage'],
  ['perf', 'performance', 'latency', 'bottleneck', 'profil', 'rerender'],
  ['vuln', 'vulnerability', 'security', 'xss', 'csrf', 'injection', 'owasp'],
  ['authn', 'authz', 'authentication', 'authorization', 'jwt', 'oauth', 'session'],
  ['k8s', 'kubernetes', 'container', 'pod', 'docker'],
  ['ci', 'cicd', 'pipeline', 'workflow', 'build'],
  ['oom', 'memory', 'leak', 'heap'],
  ['refactor', 'modular', 'decoupl', 'coupling', 'legacy'],
];

function buildSynonymMap(): Map<string, string[]> {
  const map = new Map<string, Set<string>>();
  for (const cluster of SYNONYM_CLUSTERS) {
    const stemmedCluster = cluster.map((t) => stemToken(t));
    for (const term of stemmedCluster) {
      let existing = map.get(term);
      if (!existing) {
        existing = new Set<string>();
        map.set(term, existing);
      }
      for (const peer of stemmedCluster) {
        if (peer !== term) {
          existing.add(peer);
        }
      }
    }
  }
  const finalMap = new Map<string, string[]>();
  for (const [k, set] of map.entries()) {
    finalMap.set(k, Array.from(set));
  }
  return finalMap;
}

const SYNONYM_MAP = buildSynonymMap();

const NEGATIVE_CLAUSE_RE =
  /\b(?:do\s+not|don't|never|not)\s+(?:use|trigger|apply|invoke|activate)\s+(?:this\s+skill\s+)?(?:for|when|on|if)\b[^.\n;]*/gi;

function extractAndStripNegativeClauses(text: string): {
  positiveText: string;
  negativeTokens: Set<string>;
} {
  const negativeTokens = new Set<string>();
  const positiveText = text.replace(NEGATIVE_CLAUSE_RE, (matchedClause) => {
    for (const tok of tokenize(matchedClause)) {
      negativeTokens.add(tok);
    }
    return ' ';
  });
  return { positiveText, negativeTokens };
}

function makeBigrams(tokens: string[]): Set<string> {
  const clean = tokens.filter((t) => !t.includes('-'));
  const bigrams = new Set<string>();
  for (let i = 0; i + 1 < clean.length; i++) {
    const a = clean[i];
    const b = clean[i + 1];
    if (a && b) {
      bigrams.add(`${a}__${b}`);
    }
  }
  return bigrams;
}

interface IndexedDoc {
  skill: LoadedSkill;
  termFreq: Map<string, number>;
  docLen: number;
  highSignalBigrams: Set<string>;
  negativeOnlyTerms: Set<string>;
}

const K1 = 1.4;
const B = 0.65;
const SYNONYM_WEIGHT = 0.42;

/**
 * Multi-field weighted BM25 search and trigger routing engine.
 * Weights `id`, `description`, `title`, and `tags` highest—mirroring real coding
 * agent skill routers where frontmatter `name` + `description` govern activation.
 * Never indexes `eval.json` to ensure zero evaluation data leakage.
 */
export class SkillSearchIndex {
  private readonly docs: IndexedDoc[];
  private readonly docFreq: Map<string, number>;
  private readonly bigramDocFreq: Map<string, number>;
  private readonly avgDocLen: number;

  constructor(skills: LoadedSkill[]) {
    this.docs = [];
    this.docFreq = new Map<string, number>();
    this.bigramDocFreq = new Map<string, number>();

    let totalLen = 0;

    for (const skill of skills) {
      const termFreq = new Map<string, number>();
      let weightedLen = 0;

      const addWeightedField = (text: string, weight: number): string[] => {
        const tokens = tokenize(text);
        for (const tok of tokens) {
          termFreq.set(tok, (termFreq.get(tok) ?? 0) + weight);
          weightedLen += weight;
        }
        return tokens;
      };

      const rawDesc = skill.frontmatter?.description ?? '';
      const descSplit = extractAndStripNegativeClauses(rawDesc);
      const bodySplit = extractAndStripNegativeClauses(skill.body);

      const idTokens = addWeightedField(skill.id, 3.6);
      if (skill.frontmatter?.name && skill.frontmatter.name !== skill.id) {
        addWeightedField(skill.frontmatter.name, 2.5);
      }
      const titleTokens = addWeightedField(skill.meta.title, 3.3);
      const descTokens = addWeightedField(descSplit.positiveText, 3.5);
      const tagTokens = addWeightedField(skill.meta.tags.join(' '), 3.3);
      const summaryTokens = addWeightedField(skill.meta.summary, 2.3);
      addWeightedField(skill.meta.category, 1.8);
      const headingTokens = addWeightedField(skill.headings.join(' '), 2.0);
      addWeightedField(bodySplit.positiveText, 1.0);

      const highSignalBigrams = new Set<string>();
      for (const tokenSeq of [
        idTokens,
        titleTokens,
        descTokens,
        tagTokens,
        summaryTokens,
        headingTokens,
      ]) {
        for (const bg of makeBigrams(tokenSeq)) {
          highSignalBigrams.add(bg);
        }
      }

      // Terms appearing in explicit "Do NOT use for ..." guardrails that are NOT part of positive core metadata
      const positiveCoreTerms = new Set<string>([
        ...idTokens,
        ...titleTokens,
        ...descTokens,
        ...tagTokens,
      ]);
      const negativeOnlyTerms = new Set<string>();
      for (const neg of descSplit.negativeTokens) {
        if (!positiveCoreTerms.has(neg)) {
          negativeOnlyTerms.add(neg);
        }
      }
      for (const neg of bodySplit.negativeTokens) {
        if (!positiveCoreTerms.has(neg) && !termFreq.has(neg)) {
          negativeOnlyTerms.add(neg);
        }
      }

      for (const uniqueTerm of termFreq.keys()) {
        this.docFreq.set(uniqueTerm, (this.docFreq.get(uniqueTerm) ?? 0) + 1);
      }
      for (const uniqueBg of highSignalBigrams) {
        this.bigramDocFreq.set(uniqueBg, (this.bigramDocFreq.get(uniqueBg) ?? 0) + 1);
      }

      const finalDocLen = Math.max(1, weightedLen);
      totalLen += finalDocLen;

      this.docs.push({
        skill,
        termFreq,
        docLen: finalDocLen,
        highSignalBigrams,
        negativeOnlyTerms,
      });
    }

    this.avgDocLen = this.docs.length > 0 ? totalLen / this.docs.length : 1;
  }

  private computeIdf(df: number): number {
    const n = this.docs.length;
    return Math.log((n - df + 0.5) / (df + 0.5) + 1);
  }

  public search(query: string, options?: SearchOptions): SearchHit[] {
    const queryTokens = tokenize(query);
    if (queryTokens.length === 0 || this.docs.length === 0) {
      return [];
    }

    // Build weighted query terms: direct tokens get 1.0, synonym expansions get SYNONYM_WEIGHT
    const queryWeights = new Map<string, number>();
    for (const qt of queryTokens) {
      queryWeights.set(qt, (queryWeights.get(qt) ?? 0) + 1.0);
      const synonyms = SYNONYM_MAP.get(qt);
      if (synonyms) {
        for (const syn of synonyms) {
          if (!queryWeights.has(syn)) {
            queryWeights.set(syn, SYNONYM_WEIGHT);
          }
        }
      }
    }

    const queryBigrams = makeBigrams(queryTokens);
    const hits: SearchHit[] = [];

    for (const doc of this.docs) {
      if (options?.category && doc.skill.meta.category !== options.category) {
        continue;
      }
      if (options?.pack && doc.skill.meta.pack !== options.pack) {
        continue;
      }

      let score = 0;
      const matchedTerms: string[] = [];

      for (const [qTerm, qWeight] of queryWeights.entries()) {
        const tf = doc.termFreq.get(qTerm) ?? 0;
        if (tf <= 0) {
          continue;
        }
        const df = this.docFreq.get(qTerm) ?? 0;
        const idf = this.computeIdf(df);
        const normDenom = tf + K1 * (1 - B + B * (doc.docLen / this.avgDocLen));
        const bm25Term = idf * ((tf * (K1 + 1)) / normDenom);
        score += bm25Term * qWeight;
        if (qWeight >= 1.0) {
          matchedTerms.push(qTerm);
        }
      }

      // Phrase / adjacent bigram bonus across high-signal metadata fields
      for (const bg of queryBigrams) {
        if (doc.highSignalBigrams.has(bg)) {
          const bgDf = this.bigramDocFreq.get(bg) ?? 1;
          score += 2.1 * this.computeIdf(bgDf);
        }
      }

      // Respect explicit "Do NOT use for ..." guardrail terms
      let negHits = 0;
      for (const qt of queryTokens) {
        if (doc.negativeOnlyTerms.has(qt)) {
          negHits++;
        }
      }
      if (negHits > 0 && score > 0) {
        score = Math.max(0, score - negHits * 1.8);
      }

      if (score > 0) {
        hits.push({
          skill: doc.skill,
          score: Number(score.toFixed(4)),
          matchedTerms: Array.from(new Set(matchedTerms)),
        });
      }
    }

    hits.sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return a.skill.id.localeCompare(b.skill.id);
    });

    const limit = options?.limit;
    if (limit !== undefined && limit > 0) {
      return hits.slice(0, limit);
    }
    return hits;
  }
}
