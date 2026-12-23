# Shape: Terms of Service and Privacy Policy pages (B325)

`/terms` and `/privacy` on the web, open to anyone, and the links to them: phone Welcome and create account, web auth
pages, Help (Settings and Me), and email footers. The words are in `text.md`.
No route in the contract, no table, no permission, no new setting.

Sources: backlog B325, roadmap V0 "Release basics" (Edan 2026-12-22), B328 (`../2026-12-22-2308-help-screens/`),
B324, B391, ADR 0011, ADR 0020 point 4. Pictures: none of the two pages, so a plain text page in v4 style. The links are
drawn in `design/v4/login`: "Privacy · Terms" at the bottom left (web), "By continuing, you agree..." (`phone-welcome`).

## The pages

- Web routes under the root, bare (no sidebar), each loaded on its own with `lazyPage`. `gateFor` answers `show`
  for both paths before anything else, as for `/join`: signed out, no business yet, a tech, or still loading
- Look: new `TextPage` in `@jovi/ui/web` (logo, h1, "Last updated", h2 sections, paragraphs and lists, a foot): white page,
  one column 680 px wide at most, v4 text sizes, 16 px sides at 390 px, long words break. Real headings and lists
- The foot links to the other page. The browser tab says "Privacy Policy · {product}"
- The API's `web-host.ts` already answers the web page for any path it doesn't know: a test pins it for these two

## The words

- Long text is **not** in `en.ts`, which every page loads: it lives in `apps/web/src/features/legal/content/privacy.ts` and
  `terms.ts`, as plain data (sections of paragraphs and lists), loaded only with its page. Short labels stay in
  `t()`. `standards/web/app.md` and `constants-and-text.md` get one line about this exception
- Dates: `LEGAL_PAGES.updated` per page, shown by a formatter. Whoever changes the text changes it
- **What only Edan can give** is one constant, `LEGAL_DETAILS` in `packages/shared/src/legal.ts`:
  `{ companyName, postalAddress, governingState }`, all `null`. Null leaves the line or section out. The postal
  address shows only with a company name. No setting: it is the same in every environment and is reviewed like the text
- The support address is `EXPO_PUBLIC_SUPPORT_EMAIL` (B328). Unset: the pages point to Send feedback

## The links

`packages/shared/src/legal.ts` takes `LEGAL_PAGES` over from `help.ts`, turns `areLive` on, and adds
`legalUrls(origin)`: both full urls, or null when not live or there is no address. `areLive` stays: it is the one switch that hides every link if
Edan wants the text changed first.

| Where                           | What                                                                                              |
| ------------------------------- | ------------------------------------------------------------------------------------------------- |
| Web Settings > Help, phone Help | Already built (B328): show by the switch                                                          |
| Web auth pages                  | "Privacy · Terms" at the bottom (`FormPage` gets `foot`), as drawn. No "Help": it needs a log in  |
| Web create account              | Under the button: "By creating an account, you agree to the Terms of Service and Privacy Policy." |
| Phone Welcome, create account   | The sentence `auth.welcome.terms` (a dead line today), and under it two `TextLink`s               |
| Customer emails                 | Footer: "Sent with {product} for {business}." and "Privacy: {url}"                                |
| Invite email                    | After "Sent by {product} for {business}": Terms and Privacy links                                 |

- Web links open a new tab, so a half-filled form stays
- Phone: `LegalLinks` in `features/auth`, passed as the last child of `WelcomePage`, so `packages/ui/src/components` does not
  change (PR 775 works there). Two buttons of 44 px, not words inside the sentence: a screen reader can't
  reach a link inside a text on iOS. If the browser doesn't open, a line names the address
- Code emails have no footer and stay as they are: create account, one step before, has the links
- Emails: the origin is `PUBLIC_API_URL` (messaging has it; identity has it as `webAddress`). No address: no line. The text is
  the same on each retry. A retry that crosses the deploy has the old key with a new body and may be refused once: accepted

## Facts checked (2026-12-23)

| Text says                                     | Source                                                                                              |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Companies that get data                       | `apps/api/src/integrations/*`, `infra/README.md` (Cloudflare Email Routing), US regions in `infra/` |
| No tracking, no error tracker                 | no such package; Sentry is a no-op port. **Adding Sentry must change the policy**                   |
| Location at two taps; for an offer, not saved | `phone-location.ts`, `measureOfferDistance` ("Never saved")                                         |
| Photo details removed                         | phone `jpeg-clean.ts`, web `finished-photo.ts`                                                      |
| Tech sees a customer until the close          | B433, `jobs.sees_customer`; offers `dispatch.offer_view` (city or ZIP)                              |
| Receipt link 7 days, short names              | `messaging.receipt_page`, `receipt.page.ts`                                                         |
| Unsubscribe scope                             | `ALWAYS_SENT` in `customer-email.ts`; the hash stays after an erase                                 |
| Backups 90 days, monthly 7 years              | `infra/README.md`, `modules/backup/variables.tf`, `scripts/backup/db.mjs` (`BUSINESS_DATA` stays)   |
| Exports 7 days, logs 30 days                  | `files.stale_files`; `standards/global/logging.md` (Google Cloud's default)                         |
| Delete my account                             | `identity.delete_my_account`, `erase_member_data`                                                   |
| Username kept scrambled for good              | `identity.reserved_usernames` (HMAC, append only)                                                   |
| Google listing name and address in History    | migration `20261220202500`: marked not personal in `audit.columns`                                  |
| What the phone keeps                          | `saved-reads.ts`, `draft-store.ts`, `last-business-store.ts`, `close-outbox.ts`, `share-device.ts`  |
| Customer erase and what stays                 | `customers.erase` leaves photos, `fix_requests.note`, `entries.reason` and `hand_backs.reason`      |

Found while checking: **no screen calls `eraseCustomer`** (API only), so the text says the owner writes to us. A closed
business's data has no end date (#623, B387). Neither blocks this item.
Not known from the repo: which mail service holds the support mailbox behind Cloudflare. If it is a
company the text doesn't name (like Gmail), add it before the pilot.

## Help follow-ups (B493): none is needed first

- "Version and device go with feedback": the policy now says it. The line on the screen stays B493
- "A line when Terms or Privacy fails to open" is the phone's Help (`HelpScreen` swallows the error). On the web they are plain links.
  The new phone links have the line from the start; Help can use the same words in B493
- Stronger tests don't depend on this

## Decisions (autopilot, small and reversible)

- 18 or older, "as is" with no dollar limit, "no charge unless you agree to a price first", not for children: plain defaults, for Edan
  and a lawyer to confirm. No answer time is promised, as in B328
- Not on the receipt and unsubscribe pages: they are the business's pages

## Touches

`packages/shared/src` (legal, help, index), `packages/ui/src/web` (`TextPage`, `FormPage`), `packages/ui/visual`, `apps/web/src/features/legal` (new),
`apps/web/src/features/auth`, `apps/web/src/features/settings` (test), `apps/web/src/routes`, `apps/web/src/router.ts`, `apps/web/src/i18n`, `apps/mobile/src/features/auth`,
`apps/mobile/src/features/help`, `apps/mobile/src/i18n`, `apps/api/src/modules/messaging` (customer email footer), `apps/api/src/modules/identity`
(invite email footer), `apps/api/src/platform/http` (test), `scripts` (one test). No table.
