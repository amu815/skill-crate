---
name: pr-forensics
description: Review pull requests and git diffs for blast radius, breaking API changes, auth or security regressions, dropped test coverage, and swallowed errors before merge.
---

# PR Forensics

## When to Use

Use when reviewing a pull request, auditing a branch `git diff` before merge, or assessing runtime risk on production code paths. Skip for greenfield scaffolding or formatting-only diffs.

## Workflow

1. **Map the blast radius**: Run `git diff --stat` against the base branch. Review touched files from highest risk to lowest: auth boundaries, billing or state mutations, public contracts, database writes, shared utilities, and leaf UI or tests.
2. **Audit public contracts and callers**: Check every changed function signature, exported type, CLI flag, event payload, and HTTP route. Search repository call sites to confirm callers handle updated argument shapes, nullability, and return values.
3. **Trace failure and security paths**: Read changed conditionals, catch blocks, and early returns line by line. Flag swallowed exceptions, unvalidated external inputs, missing tenant or permission checks, unbounded loops, and leaked resources.
4. **Verify state ordering and concurrency**: Check sequencing across validation, database writes, cache invalidation, and queue or webhook side effects. Identify partial-write corruption if a downstream call throws mid-request.
5. **Cross-check test evidence**: Match every modified production branch to a concrete test assertion. Flag deleted assertions, weakened matchers, over-mocked units under test, and missing negative-path coverage.

## Guardrails & Verification

- Cite an exact `file:line` location and concrete failure scenario for every finding; omit subjective style nitpicks.
- Block merge approval whenever auth checks, input validation, or transaction boundaries regress without replacement coverage.
- Request clarification when a diff edits generated files, lockfiles, or migrations without matching source updates.
- Execute targeted local tests when shell access is available rather than relying on static diff reading alone.

## Output Format

- **Verdict**: `APPROVE`, `APPROVE WITH NITS`, or `BLOCK` with a one-sentence blast-radius summary.
- **Blocking Findings**: Numbered items with `[severity] file:line`, trigger condition, runtime impact, and minimal fix.
- **Non-Blocking Notes**: Concise `file:line` suggestions on edge-case tests or observability.
- **Verification Gaps**: Untested branches or pre-merge checks still needed.
