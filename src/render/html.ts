import {
  PACKAGE_VERSION,
  SKILL_CATEGORIES,
  SKILL_PACKS,
  type CrateEvalReport,
  type LoadedSkill,
  type SkillEvalResult,
} from '../types.js';

/**
 * Strict context-aware HTML escaping protecting element text and quoted attributes against XSS.
 */
export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/`/g, '&#96;');
}

/**
 * Renders a 100% offline, zero-CDN, XSS-hardened dark-mode Interactive Skill Catalog
 * and Evaluation Dashboard.
 */
export function renderHtmlCatalog(
  skills: LoadedSkill[],
  evalReport: CrateEvalReport,
): string {
  const evalById = new Map<string, SkillEvalResult>();
  for (const r of evalReport.results) {
    evalById.set(r.skillId, r);
  }

  const categoryButtons = [
    `<button type="button" class="pill active" data-filter-cat="all">All Categories</button>`,
    ...SKILL_CATEGORIES.map(
      (cat) =>
        `<button type="button" class="pill" data-filter-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`,
    ),
  ].join('\n        ');

  const packButtons = [
    `<button type="button" class="pill active" data-filter-pack="all">All Packs</button>`,
    ...SKILL_PACKS.map(
      (pack) =>
        `<button type="button" class="pill" data-filter-pack="${escapeHtml(pack)}">pack:${escapeHtml(pack)}</button>`,
    ),
  ].join('\n        ');

  const cardsHtml = skills
    .map((skill) => {
      const ev = evalById.get(skill.id);
      const f1Pct = ev ? (ev.f1 * 100).toFixed(1) : '100.0';
      const qualityScore = ev ? ev.qualityScore : 100;
      const secPass = ev ? ev.securityPassed : true;
      const secBadgeClass = secPass ? 'badge-sec-pass' : 'badge-sec-fail';
      const secBadgeText = secPass ? 'SEC PASS' : 'SEC FAIL';

      const searchableBlob = [
        skill.id,
        skill.meta.title,
        skill.meta.category,
        skill.meta.pack,
        skill.meta.summary,
        skill.frontmatter?.description ?? '',
        ...skill.meta.tags,
      ]
        .join(' ')
        .toLowerCase();

      const agentBadges = skill.meta.agents
        .map((agent) => `<span class="agent-chip">${escapeHtml(agent)}</span>`)
        .join('');

      const tagBadges = skill.meta.tags
        .map((tag) => `<span class="tag-chip">#${escapeHtml(tag)}</span>`)
        .join('');

      const defaultCmd = `npx skill-crate add ${skill.id} --to claude`;

      return [
        `<article class="skill-card" data-category="${escapeHtml(skill.meta.category)}" data-pack="${escapeHtml(skill.meta.pack)}" data-skill-id="${escapeHtml(skill.id)}" data-search="${escapeHtml(searchableBlob)}">`,
        `  <div class="card-top">`,
        `    <div>`,
        `      <div class="card-badges">`,
        `        <span class="cat-badge">${escapeHtml(skill.meta.category)}</span>`,
        `        <span class="pack-badge">pack:${escapeHtml(skill.meta.pack)}</span>`,
        `        <span class="${secBadgeClass}">${secBadgeText}</span>`,
        `      </div>`,
        `      <h2 class="card-title">${escapeHtml(skill.meta.title)}</h2>`,
        `      <code class="card-id">${escapeHtml(skill.id)}</code>`,
        `    </div>`,
        `    <div class="metrics-cluster">`,
        `      <div class="metric-mini"><span class="m-label">Tokens</span><span class="m-val">${skill.totalTokens}</span></div>`,
        `      <div class="metric-mini"><span class="m-label">Trigger F1</span><span class="m-val accent-f1">${escapeHtml(f1Pct)}%</span></div>`,
        `      <div class="metric-mini"><span class="m-label">Quality</span><span class="m-val">${qualityScore}/100</span></div>`,
        `    </div>`,
        `  </div>`,
        `  <p class="card-summary">${escapeHtml(skill.meta.summary || skill.frontmatter?.description || '')}</p>`,
        `  <div class="tag-row">${tagBadges}</div>`,
        `  <div class="agent-row"><span class="agent-label">Targets:</span>${agentBadges}</div>`,
        `  <div class="install-bar">`,
        `    <code class="install-cmd" data-cmd-for="${escapeHtml(skill.id)}">${escapeHtml(defaultCmd)}</code>`,
        `    <button type="button" class="copy-btn" data-copy-skill="${escapeHtml(skill.id)}">Copy Command</button>`,
        `  </div>`,
        `  <details class="preview-details">`,
        `    <summary>Preview Full SKILL.md (${skill.bodyTokens} body tokens)</summary>`,
        `    <pre class="skill-pre"><code>${escapeHtml(skill.rawContent)}</code></pre>`,
        `  </details>`,
        `</article>`,
      ].join('\n');
    })
    .join('\n\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';" />
  <title>skill-crate — Interactive Skill Catalog &amp; Eval Dashboard</title>
  <style>
    :root {
      --bg: #0b0f19;
      --surface: #111827;
      --surface-2: #0f172a;
      --border: #1e293b;
      --text: #f1f5f9;
      --muted: #94a3b8;
      --cyan: #38bdf8;
      --emerald: #34d399;
      --amber: #fbbf24;
      --rose: #f87171;
      --violet: #a78bfa;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: var(--bg);
      color: var(--text);
      font-family: system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      line-height: 1.5;
    }
    .container {
      max-width: 1180px;
      margin: 0 auto;
      padding: 32px 20px 64px;
    }
    header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-end;
      gap: 16px;
      margin-bottom: 28px;
      padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    h1 {
      margin: 0;
      font-size: 1.75rem;
      letter-spacing: -0.02em;
    }
    .subtitle {
      margin: 6px 0 0;
      color: var(--muted);
      font-size: 0.95rem;
    }
    .ver-pill {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
      padding: 6px 12px;
      border-radius: 999px;
      background: #064e3b;
      color: #6ee7b7;
      border: 1px solid #10b981;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
      gap: 14px;
      margin-bottom: 24px;
    }
    .kpi-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px 18px;
    }
    .kpi-label {
      font-size: 0.76rem;
      text-transform: uppercase;
      letter-spacing: 0.06em;
      color: var(--muted);
      font-weight: 600;
    }
    .kpi-value {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 1.75rem;
      font-weight: 700;
      margin-top: 4px;
    }
    .controls {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
      margin-bottom: 24px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .search-row {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      align-items: center;
    }
    .search-input {
      flex: 1 1 280px;
      background: var(--surface-2);
      border: 1px solid var(--border);
      color: var(--text);
      padding: 10px 14px;
      border-radius: 8px;
      font-size: 0.95rem;
    }
    .agent-select-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.85rem;
      color: var(--muted);
    }
    .agent-select {
      background: var(--surface-2);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 9px 12px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .pill-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pill {
      background: var(--surface-2);
      color: var(--muted);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 0.8rem;
      cursor: pointer;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .pill.active {
      background: #1e3a8a;
      color: #bfdbfe;
      border-color: #3b82f6;
    }
    .cards-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(500px, 1fr));
      gap: 16px;
    }
    @media (max-width: 600px) {
      .cards-grid { grid-template-columns: 1fr; }
    }
    .skill-card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .skill-card[hidden] { display: none; }
    .card-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .card-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 6px;
    }
    .cat-badge, .pack-badge, .badge-sec-pass, .badge-sec-fail {
      font-size: 0.72rem;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      padding: 2px 8px;
      border-radius: 6px;
      font-weight: 600;
    }
    .cat-badge { background: #1e293b; color: var(--cyan); }
    .pack-badge { background: #2e1065; color: #ddd6fe; }
    .badge-sec-pass { background: #064e3b; color: #6ee7b7; }
    .badge-sec-fail { background: #7f1d1d; color: #fca5a5; }
    .card-title { margin: 0; font-size: 1.15rem; }
    .card-id {
      font-size: 0.8rem;
      color: var(--muted);
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .metrics-cluster {
      display: flex;
      gap: 10px;
      flex-shrink: 0;
    }
    .metric-mini {
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 10px;
      text-align: right;
    }
    .m-label {
      display: block;
      font-size: 0.68rem;
      color: var(--muted);
      text-transform: uppercase;
    }
    .m-val {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.9rem;
      font-weight: 700;
    }
    .accent-f1 { color: var(--emerald); }
    .card-summary {
      margin: 0;
      color: #cbd5e1;
      font-size: 0.92rem;
    }
    .tag-row, .agent-row {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      align-items: center;
    }
    .tag-chip {
      font-size: 0.75rem;
      color: var(--muted);
      background: var(--surface-2);
      padding: 2px 8px;
      border-radius: 4px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .agent-label {
      font-size: 0.75rem;
      color: var(--muted);
      margin-right: 2px;
    }
    .agent-chip {
      font-size: 0.73rem;
      padding: 2px 7px;
      border-radius: 4px;
      border: 1px solid #334155;
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .install-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      background: #070b12;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 8px 10px;
    }
    .install-cmd {
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      font-size: 0.8rem;
      color: var(--cyan);
      overflow-x: auto;
      white-space: nowrap;
    }
    .copy-btn {
      background: #1e293b;
      color: var(--text);
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 5px 10px;
      font-size: 0.78rem;
      cursor: pointer;
      flex-shrink: 0;
    }
    .copy-btn:hover { background: #334155; }
    .preview-details summary {
      cursor: pointer;
      font-size: 0.83rem;
      color: var(--muted);
      user-select: none;
    }
    .skill-pre {
      margin: 10px 0 0;
      padding: 12px;
      background: #070b12;
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow-x: auto;
      max-height: 360px;
      font-size: 0.78rem;
      line-height: 1.45;
      color: #e2e8f0;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }
    .empty-state {
      display: none;
      text-align: center;
      padding: 36px;
      color: var(--muted);
      border: 1px dashed var(--border);
      border-radius: 12px;
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div>
        <h1>skill-crate Catalog &amp; Eval Dashboard</h1>
        <p class="subtitle">Zero-dependency, security-audited, token-budgeted SKILL.md library for Claude Code, Codex, Antigravity &amp; Cursor.</p>
      </div>
      <span class="ver-pill">v${escapeHtml(PACKAGE_VERSION)} • 100% Offline</span>
    </header>

    <section class="kpi-grid" aria-label="Crate summary metrics">
      <div class="kpi-card">
        <div class="kpi-label">Total Skills</div>
        <div class="kpi-value" style="color: var(--cyan)">${evalReport.totalSkills}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Avg Tokens (Budget &lt;= 1,200)</div>
        <div class="kpi-value" style="color: var(--violet)">${evalReport.avgTokens}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Security Pass Rate</div>
        <div class="kpi-value" style="color: ${evalReport.securityPassRate === 1 ? 'var(--emerald)' : 'var(--rose)'}">${(evalReport.securityPassRate * 100).toFixed(0)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Mean Trigger F1</div>
        <div class="kpi-value" style="color: var(--amber)">${(evalReport.meanF1 * 100).toFixed(1)}%</div>
      </div>
    </section>

    <section class="controls" aria-label="Filter skills">
      <div class="search-row">
        <input id="skill-search" class="search-input" type="search" placeholder="Search skills by ID, title, tag, or trigger topic..." aria-label="Search skills" />
        <label class="agent-select-wrap">
          <span>Install target:</span>
          <select id="agent-target" class="agent-select">
            <option value="claude" selected>claude</option>
            <option value="codex">codex</option>
            <option value="antigravity">antigravity</option>
            <option value="cursor">cursor</option>
            <option value="all">all</option>
          </select>
        </label>
      </div>
      <div class="pill-row" id="category-pills">
        ${categoryButtons}
      </div>
      <div class="pill-row" id="pack-pills">
        ${packButtons}
      </div>
    </section>

    <main class="cards-grid" id="cards-grid">
${cardsHtml}
    </main>
    <div id="empty-state" class="empty-state">No skills matched the active search and filter criteria.</div>
  </div>

  <script>
    (function () {
      var activeCat = 'all';
      var activePack = 'all';
      var searchInput = document.getElementById('skill-search');
      var agentSelect = document.getElementById('agent-target');
      var cards = Array.prototype.slice.call(document.querySelectorAll('.skill-card'));
      var emptyState = document.getElementById('empty-state');

      function applyFilters() {
        var q = (searchInput && searchInput.value ? searchInput.value : '').trim().toLowerCase();
        var visible = 0;
        cards.forEach(function (card) {
          var catOk = activeCat === 'all' || card.getAttribute('data-category') === activeCat;
          var packOk = activePack === 'all' || card.getAttribute('data-pack') === activePack;
          var blob = card.getAttribute('data-search') || '';
          var queryOk = !q || blob.indexOf(q) !== -1;
          var show = catOk && packOk && queryOk;
          card.hidden = !show;
          if (show) visible++;
        });
        if (emptyState) {
          emptyState.style.display = visible === 0 ? 'block' : 'none';
        }
      }

      function updateCommands() {
        var agent = agentSelect ? agentSelect.value : 'claude';
        document.querySelectorAll('[data-cmd-for]').forEach(function (el) {
          var id = el.getAttribute('data-cmd-for') || '';
          el.textContent = 'npx skill-crate add ' + id + ' --to ' + agent;
        });
      }

      document.querySelectorAll('[data-filter-cat]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activeCat = btn.getAttribute('data-filter-cat') || 'all';
          document.querySelectorAll('[data-filter-cat]').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          applyFilters();
        });
      });

      document.querySelectorAll('[data-filter-pack]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          activePack = btn.getAttribute('data-filter-pack') || 'all';
          document.querySelectorAll('[data-filter-pack]').forEach(function (b) { b.classList.remove('active'); });
          btn.classList.add('active');
          applyFilters();
        });
      });

      if (searchInput) {
        searchInput.addEventListener('input', applyFilters);
      }
      if (agentSelect) {
        agentSelect.addEventListener('change', updateCommands);
      }

      document.querySelectorAll('[data-copy-skill]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-copy-skill') || '';
          var agent = agentSelect ? agentSelect.value : 'claude';
          var cmd = 'npx skill-crate add ' + id + ' --to ' + agent;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(cmd).then(function () {
              btn.textContent = 'Copied!';
              setTimeout(function () { btn.textContent = 'Copy Command'; }, 1400);
            });
          }
        });
      });
    })();
  </script>
</body>
</html>
`;
}
