# Standards for B275

- `web/app.md`: thin pages, logic in plain `.ts` steps and hooks, feature behind `index.ts`, `t()`, tokens only, the API decides
- `global/reuse.md`: sign up steps from `@jovi/shared` (`checkSignUpForm`, `askSignUpCode`, `signUpDetails`, `finishSignUp`, `secondsUntilResend`, `toUsPhone`); web `AuthCard`, `CodeBoxes`
- `global/encapsulation.md`: `supabase-js` only in `supabase-auth-client.ts`; `setup` imports `auth` only through its `index.ts`
- `global/folder-structure.md`: new feature folder `apps/web/src/features/setup`
- `api/http-contract.md`: read error codes from the contract (`resend_too_soon`, `rate_limited`, `code_invalid`, `password_rejected`, `business_limit_reached`), never messages
- `security/permissions.md`: setup, owner or tech from the token; display only
- `security/secrets.md`: no password, code or token in logs, `localStorage` or the URL
- `global/config.md`: no API or Supabase config means fail closed
- `testing/*`: tests next to code, Given/When/Then names, fakes for the API client and auth port
- ADR 0016 (owner web), ADR 0020 (email codes, invites from the phone), spec B130
