# Acceptance: Constants, text and format helpers (B54)

Source: `standards/global/constants-and-text.md` (one home for shared values, UI text by key
through `t()`, plurals/money/dates by helpers with locale and business time zone, server error
codes mapped to text, RTL-ready layout). Shared lines become vitest in `packages/shared`, app
text lines vitest in `apps/mobile/src/i18n`, the lint lines `node:test` in `scripts/`.

## Constants

- [x] Given the shared limits, when they are read from `@jovi/shared`, then invite days is 7, the default tech percent is 35 and the close cap is $100,000, and the contract schemas use the same values
- [x] Given the app locales, when they are read, then en-US is the only one and the default, a zod enum takes only those, and each locale has a text direction (Hebrew is right to left)

## Text

- [x] Given a key in the English text, when `t` is called with it, then the English text comes back
- [x] Given a text with `{name}`, when `t` gets that param, then it is filled in, and a missing param stays visible as `{name}`
- [x] Given a text with one and other forms, when `t` gets count 1 and count 3, then it picks the form by the locale's plural rules and fills in the count
- [x] Given a second locale that lacks a key, when `t` is called with it, then the English text comes back
- [x] Given every common error code, when the app looks it up, then the English text has a key for it
- [x] Given an error code the app does not know, when it is turned into text, then the API's message is shown, and with no message a general error text

## Format

- [x] Given cents, when `formatMoney` runs for en-US USD, then 1250 shows as $12.50 and -500 as -$5.00
- [x] Given a UTC time and a business time zone, when `formatDate` runs, then the date and time are in that time zone (03:00 UTC on Dec 14 is Dec 13, 10:00 PM in New York)
- [x] Given a time zone name that does not exist, when `formatDate` runs, then it throws

## RTL lint

- [x] Given a style in `apps/mobile` or `packages/ui` with `marginLeft`, `paddingRight`, `borderLeftWidth`, `left`, `right` or `textAlign: "left"`, when lint runs, then it fails and says to use start and end
- [x] Given a style with `marginStart`, `paddingEnd` and `textAlign: "auto"`, when lint runs, then it passes
- [x] Given the same left/right style in `apps/api`, when lint runs, then it is not flagged

## Permissions

- No route or data access changes; nothing to check by role or business

## Out of scope

- Hebrew text (`he.ts`) and the Israel market (later; the structure is ready)
- Icons that point a direction flip with the layout (with the first such icon, B11 or later)
- Trade words from the trade pack through `t()` (with the first screen that shows them, B11)
- A lint for raw text in JSX (propose with B11 when screens grow)
- Moving every contract enum into `constants/`: enums that the contract owns stay there
