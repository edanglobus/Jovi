# Standards for B299

- `mobile/features.md`: route renders a feature screen; data through TanStack Query hooks;
  loading, empty, error and offline states; the API decides
- `mobile/components.md`, `mobile/ui-and-design.md`: `@jovi/ui` parts and tokens only; thin
  screens, logic in plain `.ts` tested in node
- `global/reuse.md`: the choice card moves down to `@jovi/ui` (never imported sideways from
  `owner-job`); `formatMoney`, `DEFAULT_TECH_PERCENT` from `@jovi/shared`
- `global/encapsulation.md`: `business-settings` has one door, `index.ts`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`; percent limits 0-100 as the contract
- `api/http-contract.md`: read error codes (`not_found`, `service_unavailable`), never messages
- `security/permissions.md`: `team.manage` from the token is display only; the API checks
- `testing/tdd.md`: Given/When/Then names, one test per acceptance line
