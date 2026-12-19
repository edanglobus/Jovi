# 0007 Hexagonal layers inside each module

Status: accepted
Date: 2026-12-12

## Context

Edan's top priority is encapsulation and a clean split into services and middleware, and he asked
about hexagonal architecture. The spec already uses ports and adapters for vendors (8.5).

## Decision

Keep one modular monolith. Inside each module use three layers: `domain/` (pure rules),
`application/` (use cases and ports), `adapters/` (http, db). Dependencies point inward only, and
dependency-cruiser enforces it. Middleware stays generic in `platform/http`. Vendors stay shared
ports in `integrations/`.

## Consequences

Money and status rules are unit tested without a DB. A vendor or the DB can change without
touching business code, and a busy module can leave as its own service. Cost: more folders per
module, so small modules may skip `application/` until they need it.
