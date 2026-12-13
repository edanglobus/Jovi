# 0012 REST API, contract first, from zod

Status: accepted
Date: 2026-12-13

## Context

Edan asked for a documented API contract and REST as a standing way of working. The app and
autopilot runs build against the API, so they need one place that says what each route takes,
returns and refuses, and CI must catch code that drifts from it.

## Decision

- REST under `/v1`, rules in `standards/api/http-contract.md`
- The contract is code: `defineRoute` entries in `packages/shared/src/contract/`, zod schemas
  shared by app and API. `buildOpenApi` renders OpenAPI 3.1, committed as `apps/api/openapi.yaml`
- Routes are mounted only with `mountRoute`, which applies the contract's permission, input
  schemas, `Idempotency-Key` and response schema
- Tests fail when `openapi.yaml`, the contract and the served routes disagree
- Docs viewer at `/docs` (Scalar from a CDN, version and hash pinned), only with `API_DOCS=on`
- Every backlog item that adds or changes a route changes the contract first, in the same PR

Not chosen: hand-editing the YAML as the source (two sources that drift, a second schema language;
the committed YAML is generated, so it is still the file people read) and
`@hono/zod-openapi` (a runtime dependency tied to Hono and zod versions, for what a small helper
does).

## Consequences

API changes are reviewed as an `openapi.yaml` diff. A generated client or a breaking-change check
against `develop` can be added from the same document later. The idempotency key store comes with
the first money route (B16).
