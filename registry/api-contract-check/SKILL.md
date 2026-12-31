---
name: api-contract-check
description: Audit REST endpoints, OpenAPI specs, GraphQL schemas, and TypeScript SDK exports for backwards-incompatible field removals, enum narrowing, status-code shifts, and pagination breaks.
---

# API Contract Check

## When to Use

Use when modifying REST routes, OpenAPI specs, GraphQL schemas, webhook payloads, RPC definitions, or public TypeScript SDK exports used by external clients or decoupled services. Skip for private helpers inside one atomic deploy unit.

## Workflow

1. **Diff the contract surface**: Compare baseline and proposed OpenAPI specs, GraphQL SDL, route handlers, and exported SDK types (`git diff <base> -- openapi.yaml schema.graphql src/index.ts`). Inventory every touched endpoint, parameter, payload field, header, and error envelope.
2. **Audit request tightening**: Flag newly required body, query, path, or header fields; removed input union or `enum` variants; stricter validation bounds (length, regex, numeric limits); and narrower auth scopes.
3. **Audit response compatibility**: Flag removed or renamed fields, scalar or array type changes, newly nullable properties previously guaranteed non-null, and added response `enum` values that trip strict client parsers without fallback handling.
4. **Check status codes and pagination**: Inspect HTTP status-code shifts (`200` vs `201`, `404` vs `400`), error code keys, pagination cursor or `next_page` contracts, default sort order changes, idempotency, and rate-limit headers.
5. **Apply additive evolution or versioning**: Replace breaking mutations with backwards-compatible additive aliases marked `deprecated`, or isolate them behind an explicit API version and major SemVer bump.

## Guardrails & Verification

- Treat wire-format differences (camelCase vs snake_case, ISO timestamp format, `null` vs `[]`) as contract breaks even if internal TypeScript callers still compile.
- Verify rolling-deploy version skew where old clients call new servers and new clients hit unupgraded server replicas.
- Block unversioned breaking changes unless all consumers ship atomically or a major release cutover is approved.

## Output Format

- **Verdict**: `BACKWARDS-COMPATIBLE`, `CONDITIONALLY COMPATIBLE` (skew/enum notes), or `BREAKING`.
- **Breaking Changes**: Endpoint or SDK symbol, baseline vs proposed wire shape, client failure mode, and additive alternative.
- **Safe Additions**: Verified backwards-compatible fields and deprecations.
- **Versioning Plan**: SemVer bump, OpenAPI/SDK regeneration checks, and sunset window.
