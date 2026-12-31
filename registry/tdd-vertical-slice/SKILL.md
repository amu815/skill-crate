---
name: tdd-vertical-slice
description: Implement features or behavior changes via test-first Red-Green-Refactor vertical slices, writing one failing behavior test first, passing with minimal code, and refactoring under green.
---

# TDD Vertical Slice

## When to Use

Use when building a feature, adding an endpoint or domain rule, or modifying module behavior incrementally with test-first discipline. Skip for throwaway spikes or documentation-only edits.

## Workflow

1. **Plan thin vertical slices**: Decompose work by observable end-to-end behavior (happy-path input -> state/output first, then validation errors, boundary invariants, and permission denials) instead of building horizontal layers like all schemas, repositories, and controllers upfront.
2. **Red -- write one failing test**: Author a single behavior test at the public boundary of the current vertical slice. Execute the test runner and confirm it fails because the capability is absent, not from syntax or setup errors.
3. **Green -- pass with minimal code**: Implement only the simplest concrete production logic required to turn the failing test green without breaking existing tests. Omit speculative base classes, plugin hooks, extra flags, and unused helpers.
4. **Refactor -- sharpen design under green**: Eliminate duplication, clarify names, and extract focused helpers only while tests remain green, re-running the suite after each structural edit.
5. **Advance one slice at a time**: Repeat Red, Green, and Refactor for each remaining invariant and error path until every acceptance criterion is backed by an automated test.

## Guardrails & Verification

- Never write production code for a new behavior slice before observing its test fail for the expected reason.
- Test through public module boundaries and real data structures rather than mocking internal collaborators owned by the unit under test.
- Keep each Red-Green-Refactor loop small enough to discard cleanly in minutes if a design step goes sideways.
- Run the full affected test suite and static typecheck after the final Refactor pass.

## Output Format

- **Slice Plan**: Ordered list of behavioral vertical slices covering happy paths, invariants, and error handling.
- **Cycle Log**: Per-slice `Red` (test + observed failure), `Green` (minimal code + pass result), and `Refactor` summary.
- **Deferred Abstractions**: Speculative complexity deliberately left out.
- **Verification**: Final test runner and typecheck output.
