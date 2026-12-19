# 0003 Spec-driven and test-driven development with Agent OS

Status: accepted
Date: 2026-12-11

## Context

Edan requires spec first, then code, with TDD. Agents need written context to stay aligned.

## Decision

Use Agent OS v3 (vendored) for product docs, standards and spec shaping. Extend it with
`acceptance.md` + `tasks.md` per spec, `spec-first` / `tdd` / `retro` skills, and a CI gate that
blocks `feat`/`fix` PRs with no spec link or no test change.

## Consequences

Every feature leaves a spec folder behind. Small chores (`chore`, `ci`, `docs`, `deps`) skip the
spec gate.
