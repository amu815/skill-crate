---
name: release-notes-pro
description: Draft factual changelogs, SemVer version bumps, and release notes from git commit history and merged PRs with explicit Breaking Changes, Added, Fixed, and Upgrade Steps.
---

# Release Notes Pro

## When to Use

Use when cutting a release, selecting the next SemVer version (`MAJOR.MINOR.PATCH`), updating `CHANGELOG.md`, or drafting GitHub release notes and operator upgrade instructions from git commits.

## Workflow

1. **Inspect the exact commit and diff range**: Run `git log <prev-tag>..<target-ref> --oneline --no-merges` and `git diff --stat <prev-tag>..<target-ref>`. Read touched public APIs, CLI flags, environment variables, migrations, and package manifests instead of trusting commit titles alone.
2. **Select the SemVer bump from diff facts**:
   - **MAJOR**: Breaking public API, CLI, or config changes, dropped runtime versions, or required destructive migrations.
   - **MINOR**: Backwards-compatible features, new endpoints or flags, and deprecations.
   - **PATCH**: Backwards-compatible bug fixes, security fixes, and internal performance improvements.
3. **Filter internal noise and group user impact**: Omit test-only tweaks, formatting commits, and CI chores that do not affect shipped behavior. Group user-facing items under `Breaking Changes`, `Security`, `Added`, `Changed`, `Deprecated`, and `Fixed` (skipping empty headings).
4. **Write concrete, behavior-first bullets**: State the exact behavioral change, affected surface, and commit SHA or PR number (for example: "Return HTTP 429 with `Retry-After` when webhook quota is exceeded (`#218`)").
5. **Document actionable Upgrade Steps**: Provide copy-pasteable commands, config updates, and before/after code snippets whenever breaking changes, new env vars, or database migrations exist.

## Guardrails & Verification

- Ground every entry in an actual commit or code diff within `<prev-tag>..<target-ref>`; never invent PRs, capabilities, or metrics absent from git history.
- Eliminate marketing fluff, exclamation points, and vague claims like "various bug fixes and improvements".
- Flag any conflict between a requested `MINOR`/`PATCH` version and breaking changes found in the diff.

## Output Format

- **Release Header**: `## [<version>] - YYYY-MM-DD` with SemVer rationale and `<prev-tag>..<target-ref>` range.
- **Changelog Sections**: Non-empty `### Breaking Changes`, `### Security`, `### Added`, `### Changed`, and `### Fixed` bullets with refs.
- **Upgrade Steps**: Ordered migration actions and config diffs, or `No manual upgrade steps required.`
