# Tasks: optional customer email at create job and close (B124)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Tests (red): contract tests (`customers.test.ts`, `jobs.test.ts`); pgTAP
      `supabase/tests/customer_email.sql` (column check, audit "changed", erase clears it,
      `save_customer_email` rules, business A vs B, grants); API route and DB tests for create,
      close (replay), getCustomer and lookup; the two body fields with `pnpm contract`
- [x] 3. Migration `20261215181000_customer_email.sql` (+ `20261215181100` validates the check): column, audit row, `customers.answer`,
      `customers.set_email`, `jobs.save_customer_email`, `customers.erase` clears email
- [x] 4. Green: `customerSchema.email` (with `pnpm contract`), `customerRow` maps it; jobs repos
      call `jobs.save_customer_email` after create and done close (no cancel code touched)
- [x] 5. `pnpm verify` green, reviewers, retro, PR ready
