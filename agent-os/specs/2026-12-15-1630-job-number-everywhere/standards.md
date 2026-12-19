# Standards for this spec

- `standards/api/http-contract.md` (answer change, `pnpm contract`), `standards/api/modules.md`
  (dispatch reads jobs through the jobs module door)
- Idempotent replays: `http-contract.md` (idempotency keys) and `platform/idempotency`
  (`onceOnly`, stored answers live 24 hours)
- `standards/global/encapsulation.md`, `naming.md`, `constants-and-text.md` (`JOB_NUMBER_START`)
- `standards/security/permissions.md`; `standards/testing/tdd.md`, `permission-matrix.md`,
  `test-types.md`, pgTAP tests in `supabase/tests`
- Earlier spec: `specs/2026-12-15-0552-job-number` (numbers, `jobs.job_answer`)
