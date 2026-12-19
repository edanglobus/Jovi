# 0001 Modular monolith in a pnpm + Turborepo monorepo

Status: accepted
Date: 2026-12-11

## Context

Small team, one pilot business, need to move fast but grow to many businesses.

## Decision

One TypeScript API split into closed modules (identity, customers, jobs, dispatch, ledger,
messaging, analytics) that talk through `index.ts` doors and events. App, API and shared packages
live in one pnpm workspace run by Turborepo.

## Consequences

One deploy, one DB, simple local dev. Boundaries are enforced by dependency-cruiser in CI, so a
module can later move to its own service.
