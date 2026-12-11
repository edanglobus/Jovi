# Code Review

Every PR gets an agent review: locally with the `code-reviewer` agent before opening it, and
automatically on GitHub by `.github/workflows/claude-review.yml` once it is open.
Security-sensitive PRs (RLS, permissions, auth, money, secrets) also get `security-reviewer`.

Check in this order. Stop at the first level that fails:

1. **Spec**: does the change do what `acceptance.md` says, and nothing more?
2. **Tests**: was each acceptance line tested first? Do tests check behavior, not internals?
3. **Correctness**: edge cases, money rounding, time zones, permissions, idempotent listeners
4. **Boundaries**: one door per module, no sideways imports, no vendor SDK in business code
5. **Reuse**: did it duplicate something that exists in `@jovi/shared`, `@jovi/ui` or `platform/`?
6. **Simple**: could a smaller or plainer version do the same? Names from the glossary?
7. **Comments and docs**: short, say why; spec, standards and learnings updated

How to write review comments:

- Prefix: `blocker:` must fix, `suggest:` better way, `nit:` tiny, `question:` asking
- Point to the standard you rely on: `blocker: global/encapsulation, imports jobs internals`
- Suggest the fix, not only the problem
- The author resolves each thread. Merge needs all threads resolved and checks green
