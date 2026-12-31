---
name: perf-bottleneck
description: Profile and optimize slow endpoints, high CPU paths, memory leaks, and N+1 queries using reproducible baseline benchmarks, flamegraphs, and before-and-after p50/p95 measurements.
---

# Perf Bottleneck

## When to Use

Use when diagnosing high endpoint latency, throughput ceilings, CPU saturation, GC pauses, memory leaks, or slow batch jobs. Skip for unmeasured micro-optimizations on cold code paths.

## Workflow

1. **Record a reproducible baseline**: Run a deterministic benchmark with realistic payloads and concurrency (`hyperfine`, `autocannon`, `k6`, `pytest-benchmark`, or `go test -bench . -benchmem`). Capture warm-cache p50, p95, p99 latency, throughput, query count, and peak RSS/heap before editing code.
2. **Profile the top hot spot**: Collect CPU flamegraphs (`--cpu-prof`, `py-spy`, `pprof`, `perf`), heap snapshots, or trace spans with SQL query counts. Rank bottlenecks by wall-clock or allocation share and target the largest contributor first.
3. **Eliminate I/O, CPU, or memory waste**:
   - **I/O and N+1 queries**: Collapse per-row loop queries or serial RPCs into batched `WHERE id IN (...)` fetches, joins, or bounded concurrency.
   - **CPU complexity**: Replace O(n^2) scans, repeated serialization, and in-loop regex compilation with `Map`/`Set` lookups and streaming parsers.
   - **Memory churn**: Stream large payloads instead of buffering full arrays and drop unbounded caches or retained closures.
4. **Change one variable and re-measure**: Apply one targeted fix, pass correctness tests, and re-run the identical baseline harness.
5. **Discard noise-level edits**: Revert added complexity that improves the target metric by less than 5% or hurts p99 tail latency and memory headroom.

## Guardrails & Verification

- Never claim a speedup without side-by-side baseline and post-change metrics measured on the identical workload.
- Report tail latency (`p95`, `p99`) and memory delta beside p50 medians so averages do not hide tail regressions.
- Confirm identical functional outputs, transaction isolation, and cache staleness bounds via automated tests.

## Output Format

- **Baseline Profile**: Benchmark command, dataset, p50/p95/p99, memory, and top flamegraph or N+1 hot spot (`file:line` + `%`).
- **Optimization**: Bottleneck mechanism and minimal structural fix.
- **Before / After Table**: p50, p95, p99, throughput, query count, and peak memory with `%` deltas.
- **Correctness**: Test results and caching or concurrency trade-offs.
