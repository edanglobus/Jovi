# Constants, text and tokens

One home for every shared value, so nothing is typed twice and nothing drifts.

- **No magic values.** No bare strings or numbers with meaning in code: statuses, roles, limits,
  timeouts, route paths, storage keys. Name them once and import them
- **Shared constants** live in `packages/shared/src/constants/` (one file per subject, e.g.
  `jobs.ts` for statuses and their order, `limits.ts` for caps and timeouts), exported from
  `@jovi/shared`. Write them `as const` and derive the type and the zod enum from the list, like
  `permissionKeys` in `permissions.ts`. API, app and DB tests read the same list; a test keeps a
  DB enum equal to its TS list
- **Module-only constants** stay in the module's `domain/` and are not exported
- **UI text** lives in `apps/mobile/src/i18n/`: `en.ts` holds every string by key
  (`jobs.close.title`), and screens call `t("jobs.close.title")`. No text in JSX. English (US) only
  for V0; the structure is ready for `he.ts` (Hebrew, Israel market) by adding a file
- **Plurals, numbers, money, dates** are formatted by helpers that take the locale and the
  business time zone (`formatMoney`, `formatDate`), never by string building
- **Trade words** ("Job", "Tech") come from the trade pack through i18n, so a pack can rename them
- **RTL-ready layout**: use `start`/`end` (`marginStart`, `paddingEnd`, `textAlign: "auto"`),
  never `left`/`right`, and icons that point a direction flip with the layout
- **Server errors** carry a `code` (`standards/global/errors.md`); the app maps each code to an
  i18n key. The API's `message` is only an English fallback for a code the app does not know yet
- **Design values** are tokens in `packages/ui/src/tokens.ts` (colors, space, radius, text
  styles) synced from Figma; see `mobile/ui-and-design.md`
