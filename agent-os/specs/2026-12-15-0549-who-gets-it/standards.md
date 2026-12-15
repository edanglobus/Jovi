# Standards for this spec

- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/global/constants-and-text.md`, `errors.md`, `encapsulation.md`, `reuse.md`, `naming.md`
- `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- ADR 0010 (many businesses): every call names the job's business
- Rules to keep: B12 draft (`../2026-12-14-1150-create-job-screen/`), B137 assign flow and
  overlap dialog (`../2026-12-15-0110-calendar-slot-new-job/`), B145 free techs
  (`../2026-12-15-0107-free-techs/`), B13 offers (`../2026-12-14-0020-offer-accept/`)
- Patterns to copy: `features/new-job/assign.ts` (`createAssignFlow`: keep the created job, retry
  only the second call)
