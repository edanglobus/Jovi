# Standards for B97

- `web/app.md`: thin routes, features behind `index.ts`, `t()`, tokens only, the API decides
- `global/reuse.md`: sign-in logic moves down to `@jovi/shared`, not copied
- `global/encapsulation.md`: one door per feature; the vendor (`supabase-js`) in one adapter file
- `security/permissions.md`: actions not roles (`job.view_all`); app hiding is convenience only
- `security/secrets.md`: only the public Supabase url and publishable key, from `/config.json`
- `global/config.md`: no `import.meta.env`; no Supabase config means fail closed
- `global/constants-and-text.md`: `SMS_CODE_LENGTH`, `SMS_RESEND_SECONDS` from `@jovi/shared`
- `testing/*`: tests next to code, Given/When/Then names, fakes for the auth port
- ADR 0010 (businesses claim), ADR 0016 (owner web is its own app), UI built for change (autopilot skill)
