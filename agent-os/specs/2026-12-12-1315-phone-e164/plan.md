# Plan: Phone to E.164 normalizer (B02)

Backlog: B02 (F1). Pure helper, no I/O. B09 (customers) and B10 (create job) will call it.

## Task 1: Save spec documentation

This folder: `plan.md`, `shape.md`, `standards.md`, `references.md`, `acceptance.md`, `tasks.md`.

## Task 2: Red

Write `packages/shared/src/phone.test.ts`, one test per line in `acceptance.md`. See them fail
because `phone.ts` does not exist.

## Task 3: Green, refactor

`packages/shared/src/phone.ts`:

- `type E164Phone`: branded string
- `toE164(input)`: `Result<E164Phone, PhoneError>`, where `PhoneError` is `"phone_invalid"`
- `e164PhoneSchema`: zod string that transforms to `E164Phone`

Export them from `src/index.ts`.

## Task 4: Verify and ship

`pnpm verify`, reviewers, retro, PR into `pre-develop`.
