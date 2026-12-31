---
name: migration-guard
description: Plan and review zero-downtime SQL schema migrations using expand-and-contract phases, concurrent index builds, lock-timeout guards, batched backfills, and safe rollbacks.
---

# Migration Guard

## When to Use

Use when authoring, reviewing, or sequencing SQL schema migrations, column renames, constraint additions, index builds, or data backfills on live relational databases. Skip for read-only query tuning without DDL changes.

## Workflow

1. **Split into expand-and-contract phases**: Sequence additive DDL, dual-write app deploys, background backfills, read cutovers, and legacy column drops as separate releases so old and new application replicas run concurrently without errors.
2. **Audit lock hazards per DDL statement**: Check every `ALTER TABLE`, index, and constraint change for table rewrites or `AccessExclusiveLock` waits. Build indexes via `CREATE INDEX CONCURRENTLY` outside transaction blocks, and add foreign keys or check constraints with `NOT VALID` before running `VALIDATE CONSTRAINT`.
3. **Bound lock waits**: Prefix locking DDL sessions with `SET lock_timeout = '2s'` and a bounded `statement_timeout` so blocked migrations fail fast instead of queueing live traffic behind lock wait chains.
4. **Chunk idempotent backfills**: Update rows in primary-key keyset batches of 1,000 to 5,000 rows per transaction with replica-lag checks to prevent WAL spikes, dead-tuple bloat, and long row locks.
5. **Prepare rollback and validation steps**: Define a down-migration or forward-recovery plan and verification query for each phase prior to rollout.

## Guardrails & Verification

- Reject single-step column renames, premature `DROP COLUMN` changes while live code still selects `*` or references the column, and volatile non-null defaults that rewrite large tables.
- Place `CREATE INDEX CONCURRENTLY` in a non-transactional migration file and check `pg_index.indisvalid` afterward to detect failed invalid indexes.
- Test against production-scale row counts in staging and halt contract cleanup until telemetry confirms zero reads or writes on deprecated columns.

## Output Format

- **Rollout Plan**: Ordered phases (`Expand`, `Dual-Write`, `Backfill`, `Cutover`, `Contract`) with deploy prerequisites.
- **Lock Audit**: Per-statement lock mode, table-rewrite check, and `lock_timeout` wrapper.
- **SQL & Backfill Artifacts**: Transaction-safe DDL and batched keyset backfill SQL.
- **Rollback Playbook**: Recovery commands and post-phase validation queries.
