# Standards for this spec

- `api/http-contract`: contract first, GET read writes nothing, empty query value means not sent
- `api/modules`: jobs module; the split rule through `ledger/index.ts` only
- `global/encapsulation`, `global/reuse`: `features/owner-job` has one door; reuse the stepper and
  state cards; shared code moves down
- `mobile/features`, `mobile/components`, `mobile/ui-and-design`: thin screens, hooks hold logic,
  tokens, design states (loading, error, offline)
- `web/app`: drawer text through `t()`, typed client
- `global/constants-and-text`, `global/naming`: glossary "Split", "Tech share"
- `database/money-and-time`: cents only, whole percents 0-100
- `security/permissions`, `testing/permission-matrix`: `team.manage` for the preview
- `testing/tdd`, `testing/test-types`
