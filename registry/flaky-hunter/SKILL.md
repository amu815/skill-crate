---
name: flaky-hunter
description: Diagnose and fix flaky or intermittent test failures caused by async race conditions, leaked shared state, wall-clock timers, random seeds, or port collisions with stress runs.
---

# Flaky Hunter

## When to Use

Use when a unit, integration, or end-to-end test fails intermittently in CI or parallel runs, passes on retry, or depends on execution order. Skip for deterministic failures that break identically every run.

## Workflow

1. **Reproduce under stress**: Execute the suspect test repeatedly under parallel worker load (`--repeat-each=30`, `pytest --count=50`, `go test -race -count=25`, or randomized ordering) to record baseline failure rate and stack traces.
2. **Classify the flake source**: Audit five primary vectors:
   - **Async race condition**: Unawaited promises, missing readiness hooks, or assertions firing before background tasks settle.
   - **Shared state leaks**: Unreset singletons, leftover DB rows, shared temp paths, mutated env vars, or leaked mocks across tests.
   - **Clock sensitivity**: Wall-clock `Date.now()`, arbitrary `sleep()` waits, TTL edges, or timezone assumptions instead of fake timers.
   - **Seed or order drift**: Unseeded random inputs, unordered SQL queries, or map iteration assumptions.
   - **Resource collisions**: Hardcoded ports, shared Redis keys, or fixed filenames clashing across workers.
3. **Isolate the minimal trigger**: Run suspect test pairs (`A -> B` vs `B -> A`) or freeze a failing seed until failure reproduces on demand.
4. **Fix synchronization or isolation**: Replace `sleep` waits with explicit state barriers, inject fake clocks, bind ephemeral port `0`, and clean per-worker state in teardown hooks.
5. **Prove stability via stress loops**: Run 50+ sequential and parallel iterations with zero failures.

## Guardrails & Verification

- Reject fixes that merely raise timeouts, add `sleep` calls, enable blind retries, or skip tests while leaving the race condition or shared state leak intact.
- Break the guarded production branch temporarily to verify the test still catches real regressions.
- Log exact iteration counts, random seed, and worker concurrency from post-fix stress runs.

## Output Format

- **Flake Classification**: Vector (race condition, shared state, clock, seed/order, or collision) with `file:line`.
- **Reproduction**: CLI command, seed, or test pair plus baseline failure rate.
- **Root-Cause Fix**: Synchronization or isolation change applied.
- **Stress Verification**: Run count, concurrency settings, and final pass rate.
