# Standards for B300

- `web/app.md`: thin page, logic in `job-types-steps.ts` and the hook, `t()`, tokens only, the API decides
- `global/reuse.md`: `features/ui` parts, `setupBusiness`, contract routes from `@jovi/shared`
- `global/encapsulation.md`: `setup` imports `auth` and `ui` only through their doors
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, percent limits as the contract's (0-100)
- `api/http-contract.md`: read error codes and paths (`techPercent`), never messages
- `security/permissions.md`: `team.manage` from the token is display only; the API checks
- `testing/*`: Given/When/Then names, steps tested plain, page in a DOM test on a stubbed fetch
