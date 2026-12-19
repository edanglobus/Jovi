# Standards for this spec

- API: `standards/api/http-contract.md`, `standards/api/modules.md`, `standards/global/errors.md`,
  `standards/global/logging.md` (no place id, address, lat or lng in logs)
- Integrations: `standards/api/integrations.md` (port and fake), ADR 0019 (Places API (New) only)
- Security: `standards/security/input-and-data.md`, `permissions.md` (live right before a paid
  vendor call, B29)
- Mobile: `apps/mobile/AGENTS.md`, `standards/mobile/features.md` (logic in `form.ts` and
  `address-search.ts`, thin hooks), `ui-and-design.md` (no new UI)
- Tests: `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
