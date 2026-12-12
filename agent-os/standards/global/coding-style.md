# Coding Style

- Small functions that do one thing. If you need "and" to describe it, split it
- Max cognitive complexity 15 (Biome enforces)
- Early return over nested `if`
- No `any`, no `!` non-null assertion, no default exports (except Expo Router files and configs)
- `type` imports for types (`import type { X }`)
- Pure functions for business rules (split, status changes). Side effects at the edges
- No magic numbers. Name them: `const OFFER_TIMEOUT_SECONDS = 60`
- Formatting is not a style choice: Biome decides. Run `pnpm format`
