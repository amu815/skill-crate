---
name: dep-upgrade-safe
description: Upgrade npm, Python, Rust, or Go dependencies safely across major versions or security advisories by auditing upstream changelogs, inspecting lockfile diffs, running codemods, and verifying builds.
---

# Dep Upgrade Safe

## When to Use

Use when bumping major or minor dependencies, patching CVE security advisories, migrating deprecated library APIs, or untangling lockfile conflicts in npm/pnpm/Bun, Python, Rust, or Go repositories.

## Workflow

1. **Map usage and runtime constraints**: Inventory all imports, config files, peer dependencies, and engine bounds (`engines.node`, Python version, Rust MSRV, Go version) for the package. Upgrade one major dependency family per commit or PR so bisecting and rollback remain clean.
2. **Audit upstream breaking changes first**: Read official release notes and migration guides across every skipped major (`v3 -> v4 -> v5`). Catalog removed APIs, changed option defaults, ESM/CJS module shifts, and peer minimums before editing manifests.
3. **Update manifests and audit the lockfile**: Regenerate the lockfile (`package-lock.json`, `pnpm-lock.yaml`, `bun.lock`, `uv.lock`, `Cargo.lock`, `go.sum`). Check the diff for duplicate major copies, unexpected registry URLs, added `postinstall` hooks, or transitive downgrades.
4. **Migrate call sites with codemods**: Execute official upstream codemod scripts first, review their diff, and manually update remaining call sites, changed defaults, and static types.
5. **Run layered verification and smoke checks**: Pass static typecheck, lint, unit/integration suites, production bundle build, and a live runtime smoke test (booting the app, CLI, or core endpoint) to catch dynamic import or bundling errors invisible to unit mocks.

## Guardrails & Verification

- Never pass `--force` or `--legacy-peer-deps` blindly to mute peer conflicts without testing and documenting runtime compatibility.
- Stop and revert if an upgrade introduces unverified tarball URLs, suspicious lifecycle scripts, or yanked versions.
- Keep unrelated refactors or feature edits out of upgrade diffs to preserve single-commit rollbacks.

## Output Format

- **Upgrade Scope**: Package(s), `from -> to` versions, resolved CVEs, and runtime/peer impacts.
- **Breaking Changes**: Upstream API or default changes mapped to updated `file:line` call sites.
- **Lockfile Audit**: Duplicate majors, lifecycle hooks, and transitive tree notes.
- **Verification**: Typecheck, test suite, production build, and smoke check output.
