# Acceptance: New job price reads commas right (B492)

Each line becomes one test with the same words. Tests are written before code.

## Price (`apps/mobile/src/features/new-job/form.test.ts`)

- [x] Given a price with a comma that is not between groups of three ("12,50", "1,25", "1250,000"), when checked, then the price is marked as not an amount
- [x] Given a price with a space inside or a misplaced "$" ("1 250", "$", "$$45", "45$"), when checked, then the price is marked as not an amount
- [x] Given "1,250", "$1,250.50", "12.50" or "0", when checked and sent, then there is no problem and the body has 125000, 125050, 1250 or 0 cents
- [x] Given a blank price, when checked and sent, then there is no problem and the body has no price

## Permissions

No change: who may create a job is decided by the API.

## Out of scope

- The part price at close: it refuses all commas, so it never reads a wrong amount
- Jobs already saved with a wrong price: the typed text is not kept, so they can't be found
- Reading "12,50" as $12.50: the app is for US businesses, and web refuses it too
