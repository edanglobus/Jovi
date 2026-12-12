# Plan: Phone to E.164 normalizer (B02)

Backlog: B02 (F1). Pure helper in `@jovi/shared`. B08, B09 and B31 will use it.

## Task 1: Save spec documentation

This folder: `plan.md`, `shape.md`, `standards.md`, `references.md`, `acceptance.md`, `tasks.md`.

## Task 2: Red

Write `packages/shared/src/phone.test.ts`, one test per line in `acceptance.md`, importing from
the package door. See them fail because `phone.ts` does not exist.

## Task 3: Green, refactor

`packages/shared/src/phone.ts`:

- `toE164(input)`: `Result<PhoneE164, PhoneError>`
- `phoneSchema`: zod string that becomes `PhoneE164` or fails validation

Export them from `src/index.ts`.

## Task 4: Verify and ship

`pnpm verify`, reviewers, retro, PR into `pre-develop`.
