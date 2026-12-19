# 0004 develop as the working branch, main for releases

Status: accepted
Date: 2026-12-11

## Context

Edan wants a `develop` branch where daily work lands, and `main` kept for what is released.

## Decision

Work branches start from `develop` and squash-merge back into it. Releases are PRs from
`develop` to `main`, merged with a merge commit. Hotfixes branch from `main` and are merged back
into `develop`. Both `main` and `develop` are protected. CI rejects PRs into `main` from any
other branch.

## Consequences

`main` always matches production. Release PRs give one place to review what ships. Releases must
not be squashed, or `develop` and `main` histories drift apart.
