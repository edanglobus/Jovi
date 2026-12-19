# Standards for B290

- `web/app.md`: thin page, logic in a hook and plain `.ts`, feature behind `index.ts`, `t()`, tokens only, the API decides
- `global/reuse.md`: invite checks, `sendInvite` and `InviteLink` moved down from team to `features/ui` (down a level, never sideways); `firstBusinessWith`, `AuthCard`, `useOnce`, `inviteLink` from `@jovi/shared`
- `global/encapsulation.md`: `setup` imports `auth` and `ui` only through their doors, never `team`; the route only renders the page
- `global/constants-and-text.md`: name 80 and percent 0 to 100 from the contract, words in `src/i18n/en.ts`
- `api/http-contract.md`: read error codes (`already_member`, `validation_failed`), never messages
- `security/permissions.md`: business and redirect are display only from the token; `team.manage` checked by the API; the join token is shown once and not kept (`gcTime` 0)
- `testing/*`: Given/When/Then names, page in a DOM test with the API client on a stubbed fetch
