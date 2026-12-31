<p align="center">
  <img src="assets/social-preview.png" alt="skill-crate — Audited, token-budgeted skills for every AI coding agent" width="100%" />
</p>

<h1 align="center">skill-crate</h1>

<p align="center">
  <strong>Audited, token-budgeted engineering skills for Claude Code, OpenAI Codex, Antigravity, and Cursor — zero dependencies.</strong><br/>
  12 anti-slop production workflows + a local CLI installer with SHA-256 lockfile verification, security &amp; token linter, deterministic cross-skill trigger evaluator, offline HTML catalog, contributor scaffolder, and stdio MCP server.
</p>

<p align="center">
  <a href="README.ja.md">日本語 README</a> ·
  <a href="#quick-start">Quick Start</a> ·
  <a href="#the-12-curated-engineering-skills">12 Curated Skills</a> ·
  <a href="#lint--deterministic-trigger-evals">Lint &amp; Evals</a> ·
  <a href="#contribute-a-skill-in-5-minutes">Contribute a Skill</a> ·
  <a href="#mcp-server">MCP Server</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/skills-12%20audited-10b981?style=flat-square" alt="12 Audited Skills" />
  <img src="https://img.shields.io/badge/trigger%20F1-100%25-38bdf8?style=flat-square" alt="100% Trigger F1" />
  <img src="https://img.shields.io/badge/dependencies-0-10b981?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/license-MIT-94a3b8?style=flat-square" alt="MIT License" />
</p>

---

## Why `skill-crate`?

Most community skill repositories are unvetted 500-file markdown dumps with three real problems:
1. **Context bloat & AI slop**: 3,000-token motivational essays that silently degrade agent adherence.
2. **Supply-chain risk**: Community skills with zero automated checks for stealth Unicode Tags (`U+E0000+`), hidden HTML-comment directives, `curl | bash` traps, or leaked secrets.
3. **Trigger ambiguity & single-agent lock-in**: Vague descriptions that hijack unrelated prompts, packaged only for one coding agent.

`skill-crate` enforces a strict engineering bar on every bundled skill — and gives you the exact same linter & eval harness for your own team's skills:
- **Lean token budget**: Every bundled skill averages **557 body tokens** (`<= 1,200` max, descriptions `<= 240` chars).
- **100% Security Audited**: Checked offline against stealth Unicode, BiDi overrides, hidden HTML prompts, prompt injection, dangerous shell commands, hardcoded secrets, and local path leaks.
- **Deterministic Cross-Skill Trigger Evals**: Every skill ships with `eval.json` (positive `shouldTrigger` + negative `shouldNotTrigger` prompts) verified across the entire registry with **100.0% mean F1** (zero `eval.json` leakage into the BM25 index).
- **One-Command Cross-Agent Install + SHA-256 Lockfile**: Installs cleanly into **Claude Code**, **OpenAI Codex**, **Antigravity**, and **Cursor** — and detects local tampering via `skill-crate status`.

---

## Audited Scorecard

Reproduce locally anytime with `npx skill-crate eval --markdown --svg assets/crate-scorecard.svg`:

<p align="center">
  <img src="assets/crate-scorecard.svg" alt="skill-crate Security & Trigger Evaluation Scorecard" width="100%" />
</p>

---

## Quick Start

```bash
# Browse all 12 curated skills with exact token budgets
npx skill-crate list

# Search skills offline (BM25 + synonym-aware ranking)
npx skill-crate search "zero downtime migration"

# Install specific skills or curated packs into Claude Code, Codex, Antigravity, or Cursor
npx skill-crate add pr-forensics migration-guard --to claude
npx skill-crate add pack:core --to codex
npx skill-crate add all --to all

# Verify installed skills against .skill-crate.lock.json (SHA-256 tamper check)
npx skill-crate status

# Export an offline zero-CDN interactive dark-mode Skill Catalog HTML
npx skill-crate eval --html crate-catalog.html
```

*(Before npm publication, run directly via `npx github:amu815/skill-crate list` or clone and build from source.)*

---

## The 12 Curated Engineering Skills

Every skill is compatible with **Claude Code** (`.claude/skills/`), **OpenAI Codex** (`.agents/skills/` or `~/.codex/skills/`), **Antigravity** (`.agent/skills/` or `~/.agents/skills/`), and **Cursor** (`.cursor/skills/`):

| Skill ID | Category | Pack | Body Tokens | Trigger F1 | What It Standardizes |
| :--- | :--- | :--- | ---: | :---: | :--- |
| [`pr-forensics`](registry/pr-forensics/SKILL.md) | `review` | `pack:core` | 537 | 100% | Blast-radius & risk-ranked PR review (breaking APIs, dropped tests, silent catches) |
| [`tdd-vertical-slice`](registry/tdd-vertical-slice/SKILL.md) | `testing` | `pack:core` | 514 | 100% | Red-Green-Refactor vertical slices with zero speculative abstractions |
| [`bug-bisect`](registry/bug-bisect/SKILL.md) | `testing` | `pack:core` | 530 | 100% | Repro-first root-cause debugging (`git bisect`, minimal failing test, regression lock) |
| [`release-notes-pro`](registry/release-notes-pro/SKILL.md) | `ops` | `pack:core` | 581 | 100% | Fact-grounded SemVer changelogs & upgrade steps strictly from real commits |
| [`flaky-hunter`](registry/flaky-hunter/SKILL.md) | `testing` | `pack:quality` | 573 | 100% | Systematic flaky-test elimination (shared state, fake clocks, async races, stress repeats) |
| [`api-contract-check`](registry/api-contract-check/SKILL.md) | `architecture` | `pack:quality` | 539 | 100% | Backwards-compatibility & schema audit for REST, OpenAPI, GraphQL & SDKs |
| [`perf-bottleneck`](registry/perf-bottleneck/SKILL.md) | `architecture` | `pack:quality` | 600 | 100% | Measure-first CPU/heap/N+1 profiling with reproducible before/after p50/p95 proof |
| [`zero-slop-ui`](registry/zero-slop-ui/SKILL.md) | `frontend` | `pack:quality` | 596 | 100% | Intentional frontend visual craft, spacing/typography hierarchy & WCAG accessibility |
| [`sql-query-tuning`](registry/sql-query-tuning/SKILL.md) | `database` | `pack:quality` | 581 | 100% | `EXPLAIN ANALYZE`-first SQL optimization, composite indexes & keyset pagination |
| [`migration-guard`](registry/migration-guard/SKILL.md) | `database` | `pack:ops` | 546 | 100% | Zero-downtime expand-and-contract DB migrations, lock-hazard checks & safe rollbacks |
| [`dep-upgrade-safe`](registry/dep-upgrade-safe/SKILL.md) | `ops` | `pack:ops` | 545 | 100% | Staged major dependency/CVE upgrades with changelog audit & lockfile verification |
| [`incident-postmortem`](registry/incident-postmortem/SKILL.md) | `ops` | `pack:ops` | 547 | 100% | Blameless SRE postmortems with UTC timelines, impact metrics & owned actions |

---

## Lint & Deterministic Trigger Evals

Use `skill-crate` to audit **any** third-party or team `SKILL.md` file offline before installing it:

```bash
# Audit the entire registry (or any local SKILL.md / skills directory)
npx skill-crate lint
npx skill-crate lint ./path/to/untrusted/SKILL.md --strict

# Run deterministic cross-skill trigger precision/recall/F1 evaluation
npx skill-crate eval --strict
```

What `skill-crate lint` enforces:
- **Frontmatter & Budget**: Valid YAML `name` (kebab-case matching directory), concise `description` (`<= 300` chars / `<= 80` tokens), lean body (`<= 1,200` tokens), anti-slop structure & low ALL-CAPS imperative noise.
- **Security**: Zero stealth Unicode (`U+200B..U+200D`, BiDi overrides, Unicode Tags `U+E0000+`), zero hidden HTML-comment directives, zero prompt-injection phrases, zero `curl | bash` / destructive shortcuts, zero hardcoded secrets, and zero committed workstation paths.

---

## Contribute a Skill in 5 Minutes

We actively welcome PRs for high-craft domain skills (Docker, Kubernetes, Rust, Go, Terraform, GraphQL, Accessibility, Git rescue, Security hardening, etc.)!

```bash
git clone https://github.com/amu815/skill-crate.git
cd skill-crate
npm install && npm run build

# 1. Scaffold a compliant skill template (SKILL.md + meta.json + eval.json)
node dist/cli.js new your-skill-name

# 2. Fill in your workflow & trigger eval prompts, then validate everything locally
npm run typecheck && npm test && npm run validate-registry
```

See [CONTRIBUTING.md](CONTRIBUTING.md) and our `good first issue` skill bounties to claim an open skill!

---

## MCP Server

Expose the entire audited skill crate dynamically to your agent via strict NDJSON stdio JSON-RPC 2.0 (`crate_search`, `crate_get_skill`, `crate_lint_skill`, `crate_eval_summary`) without pre-loading all 12 skills into context:

### Claude Code / Cursor / Antigravity (`.mcp.json`)

```json
{
  "mcpServers": {
    "skill-crate": {
      "command": "npx",
      "args": ["-y", "skill-crate", "mcp"]
    }
  }
}
```

### OpenAI Codex CLI (`~/.codex/config.toml`)

```toml
[mcp_servers.skill-crate]
command = "npx"
args = ["-y", "skill-crate", "mcp"]
```

---

## CLI Reference

```bash
skill-crate list   [--category <cat>] [--pack <pack>] [--tag <tag>] [--json] [--markdown]
skill-crate search <query> [--limit <n>] [--json]
skill-crate add    <skill...|all|pack:core|pack:quality|pack:ops> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]
skill-crate remove <skill...> [--to claude|codex|antigravity|cursor|all] [--global] [--dir <path>]
skill-crate status [--dir <path>] [--json]
skill-crate lint   [fileOrDir] [--strict] [--json]
skill-crate eval   [skillId] [--strict] [--markdown] [--json] [--svg <path>] [--html <path>]
skill-crate new    <skill-id> [--registry <dir>]
skill-crate mcp
```

---

## Related Zero-Dep AI Engineering Suite

- **[`ctx-xray`](https://github.com/amu815/ctx-xray)** — Before turn 1: X-Ray `AGENTS.md`, `CLAUDE.md`, Skills, Hooks & `.mcp.json` for startup token tax, drift, and stealth Unicode prompt injections.
- **[`mcp-sieve`](https://github.com/amu815/mcp-sieve)** — During turns: Cut MCP tool-schema context bloat by up to 99% via a lazy-loading stdio gateway & firewall.
- **[`agent-baton`](https://github.com/amu815/agent-baton)** — Between sessions & models: Pass secret-redacted, token-budgeted handoff capsules without repeating dead-ends.
- **[`diff-radar`](https://github.com/amu815/diff-radar)** — Before commit/merge: Review 20-file AI diffs by risk, not alphabet.
- **`skill-crate`** — Curated, security-audited, eval-backed `SKILL.md` workflows for every agent.

## License

MIT © [amu815](https://github.com/amu815)
