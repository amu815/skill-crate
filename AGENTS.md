# AGENTS.md — skill-crate

## Project Overview
`skill-crate` is a curated, security-audited, token-budgeted library of cross-agent engineering `SKILL.md` modules plus a zero-dependency TypeScript CLI installer, linter, deterministic trigger evaluator, and stdio MCP server.

## Constraints
- Keep zero runtime dependencies (`node:*` built-ins only; never add entries to `dependencies` in `package.json`).
- Every skill under `registry/<id>/` must stay under the strict token budget (`<= 1,200` body tokens, description `<= 300` chars), pass all security lint checks, and include valid `meta.json` and `eval.json`.
- Keep `skill-crate mcp` stdout strictly valid NDJSON JSON-RPC 2.0 (write diagnostics to `stderr` only).
- Build synthetic secret and path fixtures dynamically in tests; never commit literal credential prefixes or workstation home paths.

## Commands
- Install dev dependencies: `npm install`
- Typecheck: `npm run typecheck`
- Build & run all unit/E2E tests: `npm test`
- Validate entire skill registry (lint + strict cross-skill trigger eval): `npm run validate-registry`
