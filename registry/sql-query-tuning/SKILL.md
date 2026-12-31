---
name: sql-query-tuning
description: Optimize slow Postgres or relational SQL queries by inspecting EXPLAIN ANALYZE plans, designing selective composite indexes, replacing deep OFFSET scans with keyset pagination, and fixing cardinality skew.
---

# SQL Query Tuning

## When to Use

Use when tuning slow `SELECT`, `UPDATE`, or reporting SQL queries, removing sequential scans or disk sorts, designing composite indexes, or replacing slow `OFFSET` pagination. Pair with `migration-guard` on live tables.

## Workflow

1. **Inspect execution plan and buffers**: Run `EXPLAIN (ANALYZE, BUFFERS)` with realistic parameters (wrap writes in `BEGIN; EXPLAIN ANALYZE ...; ROLLBACK;`). Check elapsed time, `shared hit` vs `read`/temp spills, `Rows Removed by Filter`, and heap fetches.
2. **Fix cardinality skew and non-sargable filters**:
   - Compare estimated `rows=` vs `actual rows=`; wide skew points to stale stats (`ANALYZE`), correlated columns needing extended stats, or parameter sniffing on generic plans.
   - Rewrite filters that block B-tree indexes: functions around columns (`LOWER(email)`, `DATE(created_at)`), leading wildcards (`LIKE '%term'`), implicit casts, and cross-column `OR` clauses.
3. **Design high-selectivity composite indexes**: Order B-tree composite index columns with equality filters (`=`) first, `ORDER BY` sort keys next to eliminate `Sort` spills, and range predicates (`>`, `<`, `BETWEEN`) last. Add partial `WHERE` clauses for sparse states and `INCLUDE (...)` columns for `Index Only Scan`.
4. **Replace deep OFFSET scans**: Convert `OFFSET N LIMIT K` into keyset pagination (`WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT K`), drop `SELECT *`, and remove `DISTINCT` hiding join fan-out.
5. **Re-measure and weigh write cost**: Re-run `EXPLAIN (ANALYZE, BUFFERS)` on typical and skewed tenants and confirm read gains justify `INSERT`/`UPDATE` index overhead.

## Guardrails & Verification

- Audit existing indexes first to avoid redundant prefix duplicates, and prove planner adoption via `EXPLAIN`.
- Confirm rewrites preserve `NULL` semantics (`NOT IN` vs `NOT EXISTS`), tie-breaker ordering, and row counts.
- Deploy live production indexes with `CREATE INDEX CONCURRENTLY`.

## Output Format

- **Plan Diagnosis**: Bottleneck node from `EXPLAIN (ANALYZE, BUFFERS)`, buffer reads, and row skew.
- **Rewritten SQL**: Sargable query or keyset pagination SQL.
- **Index DDL**: Composite or partial index DDL, selectivity order, and write-cost check.
- **Plan Delta**: Before vs after scan node, buffer reads, and runtime.
