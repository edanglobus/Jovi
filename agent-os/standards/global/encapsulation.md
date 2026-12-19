# Encapsulation

- Every module, feature, integration and package has one door: its `index.ts`
- Export the smallest surface. Types and functions others need, nothing more
- Keep internals in files the door does not export. Others must not import them (CI enforces)
- Hide data shape behind functions. Callers ask `getBalance(techId)`, they don't read ledger rows
- Pass dependencies in (ports, repos, clock). Don't import singletons. Makes tests easy:

```ts
export function createLedgerService(deps: { repo: LedgerRepo; clock: Clock }) { ... }
```

- If two modules need the same thing, it goes down to `packages/shared` or `platform/`, not sideways
