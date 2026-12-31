---
name: bug-bisect
description: Debug production bugs and regressions by building a minimal deterministic reproduction, narrowing root causes with git bisect, fixing the fault, and locking in a regression test.
---

# Bug Bisect

## When to Use

Use when diagnosing crashes, wrong outputs, broken invariants, or commit regressions whose root cause is unproven. Use `flaky-hunter` instead for intermittent timing flakes, and skip when no concrete defect exists.

## Workflow

1. **Create a deterministic reproduction**: Distill the bug report, payload, or stack trace into a fast automated test or single-command script that fails reliably. Record exact inputs, flags, and observed versus expected output.
2. **Bisect the fault boundary**:
   - For regressions that worked previously, run `git bisect start`, mark `bad` and `good` revisions, and execute `git bisect run <repro-cmd>` to isolate the offending commit.
   - For longstanding defects, binary-search the runtime pipeline (input -> parse -> transform -> store -> serialize) by checking intermediate state at the midpoint until the exact diverging `file:line` is found.
3. **Test single-variable hypotheses**: State one falsifiable mechanism explaining how the isolated commit or line breaks the invariant. Confirm by predicting an observable state check; revert disproven edits right away.
4. **Patch the root cause**: Fix the invariant violation where corrupt state originates rather than adding downstream null guards or silent fallback retries that hide symptoms.
5. **Lock in a permanent regression test**: Keep the minimal reproduction as an automated regression test, verify it fails without the patch and passes with it, then run the affected test suite.

## Guardrails & Verification

- Never ship a guess-and-check patch without reproducing the failure or proving the exact causal path when live execution is unsafe.
- Avoid stacking speculative edits onto failed attempts; reset unsuccessful trials with `git checkout` before testing a new hypothesis.
- Scan sibling callers and modules for copies of the same structural defect introduced in the offending commit.

## Output Format

- **Reproduction**: Minimal command or test case with actual versus expected result.
- **Fault Isolation**: Offending commit SHA from `git bisect` (or pipeline `file:line`) and proven root cause.
- **Root-Cause Fix**: Summary of the source invariant repair versus symptom masking.
- **Regression Test**: Added test location and before/after run verification.
