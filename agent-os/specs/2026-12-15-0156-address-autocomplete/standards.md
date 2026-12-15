# Standards for B82

- `api/integrations.md`: folder per kind (`maps`), port in our words, fake default, vendor name
  only in `google.ts` and `index.ts`
- `api/http-contract.md`: contract first, POST for personal search text, errors listed
- `global/config.md`, `security/secrets.md`: `GOOGLE_MAPS_API_KEY` from `Config` only, never in
  a phone build, logs or errors
- `global/errors.md`: our own `MapsUnavailable`, mapped from vendor answers
- `mobile/features.md`, `components.md`, `ui-and-design.md`, `global/constants-and-text.md`:
  logic in hooks and pure files, `@jovi/ui`, `t()`
- `testing/tdd.md`, `test-types.md` (adapter tests mock HTTP only), `permission-matrix.md`
- Keep: B12 draft (`../2026-12-14-1150-create-job-screen/`), B83 customer chip
