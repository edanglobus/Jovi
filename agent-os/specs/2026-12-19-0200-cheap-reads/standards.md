# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, `defineRoute`, `mountRoute`, OpenAPI),
  `standards/api/modules.md` (platform code, module doors)
- Security: `standards/security/permissions.md` (access checked on every call, before any 304),
  `standards/security/input-and-data.md` (no caching of personal data across people)
- Mobile: `standards/mobile/features.md` (TanStack Query, logic in plain `.ts`)
- Web: `standards/web/app.md`
- Global: `standards/global/constants-and-text.md` (`HELD_READ_MS` in `@jovi/shared`)
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
