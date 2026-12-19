# 0002 Biome, Vitest, dependency-cruiser, Lefthook

Status: accepted
Date: 2026-12-11

## Context

Agents edit many files fast. Checks must be quick enough to run after every edit.

## Decision

Biome for format + lint (one fast tool), Vitest for tests, dependency-cruiser for module
boundaries, Lefthook for git hooks, commitlint for Conventional Commits.

## Consequences

The Claude PostToolUse hook can format and lint each file in milliseconds. ESLint plugins are not
available; boundary rules live in `.dependency-cruiser.cjs` instead.
