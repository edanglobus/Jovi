# Constants, text and tokens

One home for every shared value, so nothing is typed twice and nothing drifts.

- **No magic values.** No bare strings or numbers with meaning in code: statuses, roles, limits,
  timeouts, route paths, storage keys. Name them once and import them
- **Shared constants** live in `packages/shared/src/constants/` (one file per subject:
  `limits.ts` for caps, defaults and windows, `locales.ts` for app locales), exported from
  `@jovi/shared`. Write them `as const` and derive the type and the zod enum from the list, like
  `permissionKeys` in `permissions.ts`. API, app and DB tests read the same list; a test keeps a
  DB enum equal to its TS list. Enums that are part of an API shape (job statuses, payment
  methods) stay next to their route in `contract/`
- **Module-only constants** stay in the module's `domain/` and are not exported
- **UI text** lives in `apps/mobile/src/i18n/` (web: `apps/web/src/i18n/`, ADR 0016): `en.ts` holds every string by key
  (`jobs.close.title`), and screens call `t("jobs.close.title")` (a wrong key fails typecheck).
  No text in JSX. Params are `{name}`; plurals are `{ one, other }` with `{count}`. English (US)
  only for V0; `he.ts` (Hebrew, Israel market) is a `Partial` of `en`, English fills the gaps. The
  engine (`createTranslator`, `errorText`) is in `@jovi/shared`. On the web write a key whole or with its
  section first (`` `jobs.status.${status}` ``): the build loads each word with the code that names it (B518)
- **One exception, legal text**: the long Terms and Privacy words are data in
  `apps/web/src/features/legal/content/` (B325), so `en.ts` stays short
- **Plurals, numbers, money, dates** are formatted by helpers that take the locale and the
  business time zone (`formatMoney`, `formatDate` in `@jovi/shared`), never by string building
- **The product's name** is `PRODUCT_NAME` from `@jovi/shared`, also in tests: it may still change
- **Trade words** ("Job", "Tech") come from the trade pack through i18n, so a pack can rename them
- **RTL-ready layout**: use `start`/`end` (`marginStart`, `paddingEnd`, `textAlign: "auto"`),
  never `left`/`right`, and icons that point a direction flip with the layout. A Biome plugin
  (`scripts/lint/rtl-start-end.grit`) fails left/right styles (corner radius keys too: use
  `borderTopStartRadius`) in `apps/mobile` and `packages/ui`
- **Server errors** carry a `code` (`standards/global/errors.md`); the app maps each code to an
  i18n key (`errors.<code>`, via `errorMessage`). The API's `message` is only an English fallback
  for a code the app does not know yet
- **Design values** are tokens in `packages/shared/src/tokens.ts` (colors, space, radius, text
  styles) synced from Figma. The phone reads them through `@jovi/ui`, the web as CSS variables;
  see `mobile/ui-and-design.md` and `web/app.md`. v4 tokens: `@jovi/tokens` (web: Tailwind
  classes through `@jovi/ui/web`); no raw hex string in `apps/web` or `apps/mobile` (lint, B341)
