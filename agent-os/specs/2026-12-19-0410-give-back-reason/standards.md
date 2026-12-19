# Standards for this spec

- `api/http-contract`: contract first, the read writes nothing, additive field
- `api/modules`: jobs module reads dispatch only through a door function
- `database/migrations`, `security/permissions`: replace `jobs.job_detail` in a new migration,
  door granted to no one, `job.view_all` decides who reads the reason
- `database/money-and-time`: time is UTC, shown in the business time zone
- `global/encapsulation`, `global/reuse`, `global/constants-and-text`, `global/naming`: one door
  per feature, reuse `whenOf` and `@jovi/ui` tokens, text through `t()`, glossary "give back"
- `mobile/features`, `mobile/ui-and-design`: thin screen, words decided in `owner-job.ts`
- `testing/tdd`, `testing/permission-matrix`, `testing/test-types`
