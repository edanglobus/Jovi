# Standards for B134

- `web/app.md`: thin pages, logic in plain `.ts` steps and hooks, feature behind `index.ts`, `t()`, tokens only, the API decides
- `global/reuse.md`: reset steps from `@jovi/shared` (`askPasswordReset`, `finishPasswordReset`, `passwordProblem`, `secondsUntilResend`)
- `global/encapsulation.md`: `supabase-js` only in `supabase-auth-client.ts`
- `api/http-contract.md`: the web reads error codes from the contract (`login_failed`, `rate_limited`, `code_invalid`, `password_rejected`), never messages
- `security/permissions.md`: owner or tech from actions (`job.view_all`); hiding is convenience only
- `security/secrets.md`: no password or token in logs, `localStorage` or the URL
- `global/config.md`: `webStayLoggedIn(config)`; no API or Supabase config means fail closed
- `testing/*`: tests next to code, Given/When/Then names, fakes for the API client and auth port
- ADR 0016 (owner web), ADR 0020 (no phone code in V0), spec B130 choices 3 and 4
