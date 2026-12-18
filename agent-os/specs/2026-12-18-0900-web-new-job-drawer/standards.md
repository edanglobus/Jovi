# Standards for this spec

- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client)
- API use: `standards/api/http-contract.md` (codes read: `validation_failed`, `open_job_exists`,
  `no_techs`, `tech_busy`, `maps_unavailable`, `service_unavailable`)
- Security: `standards/security/permissions.md` (actions, not roles: `job.create`, `job.assign`,
  `job.accept`, `customer.view`); personal data stays in the tab (`sessionStorage`)
- Money: integer cents (`toCents`, `formatMoney`); time: UTC, business time zone for picks
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
