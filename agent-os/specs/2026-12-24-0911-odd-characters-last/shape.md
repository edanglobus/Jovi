# Shape: fix(api): odd characters refused in the last inputs [b595]

Follow-up of B552 (#847) and B571 (`2026-12-24-0430-clean-text-left`, #883): the same rule for the inputs left.
A NUL or half an emoji ends as a 500 or is saved broken. Now 400 `validation_failed` on the field. Also B602
(review of #904): the phone sends a business name as its check reads it. No new route, error code, table,
permission or migration.

## The contract (inputs only)

All are one line: `cleanLine` from `contract/text-inputs.ts`. Trim first; lengths don't change.

| Field                                                    | Routes                                                              |
| -------------------------------------------------------- | ------------------------------------------------------------------- |
| `address.street`, `unit`, `city`, `region`, `postalCode` | `updateBusinessDetails` (`businessAddressInput`)                    |
| `googlePlace.name`, `googlePlace.address`                | `updateBusinessDetails`: a new `googlePlaceInput`                   |
| `text`                                                   | `suggestBusinessPlaces`, `suggestAddresses`                         |
| `name` (login name)                                      | `logInWithPassword`, `requestPasswordReset`, `confirmPasswordReset` |
| `name` (saved filter)                                    | `saveFilters`                                                       |
| `fileName`                                               | `startBusinessLogo`                                                 |

- `googlePlaceSchema` is also an answer (business details, suggestions), so it stays as it is.
  `googlePlaceInput = googlePlaceSchema.extend({ name, address })`, not exported from the package
- The three login routes share one `loginNameSchema`: move it above `requestPasswordReset`; keep each `describe`
- **Answers stay as they are**: `businessAddressSchema`, `googlePlaceSchema`, `savedFilterSchema`,
  `businessLogoSchema`. An old row is still read
- A 400 for a login name says nothing about an account: it depends only on what was typed
- `cleanLine` does not show in OpenAPI. Say it in the `when` of `suggestBusinessPlaces`' 400; `pnpm contract`

## Where the apps and the API clean (`oneLine`)

| Text                      | Place                                                                                                                                                                               |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Address parts             | shared `business-settings-rules.ts` `addressBody`, `missingAddressFields` (both apps)                                                                                               |
| Business search           | shared `placeSearchText` (both apps)                                                                                                                                                |
| Address search            | phone `new-job/address-search.ts` `type`, `address-suggest.ts` `addressRows`; web `ui/address-suggest.ts` `useSuggestions` (also a customer's address, B620): use `placeSearchText` |
| Google place offered      | API `identity/adapters/maps/business-place-search.ts`: its cut to 200 and 300 can halve an emoji. Clean after the cut                                                               |
| Google place picked again | shared `placeCards`: a place saved before this can be picked again                                                                                                                  |
| Login name                | shared `auth/email-login.ts` `logIn`, `askPasswordReset`, `finishPasswordReset`; web `auth/password-steps.ts` `logIn`                                                               |
| Saved filter name         | phone `search/search.ts` `saveName`: it holds a tech's name, which may be old                                                                                                       |
| Logo file name            | web `ui/business-logo.ts` `sendBusinessLogo`                                                                                                                                        |
| Business name (B602)      | phone `business-settings/edit.ts` `contactChange`                                                                                                                                   |

Saved lists on the device: the phone's saved closes and photos hold none of these fields, and the web's kept
New job draft is cleaned when its body is built. Nothing to change there.

## Our defaults

- `placeSearchText` counts as the API does (an emoji is one character). It replaces the two New job constants
  of the same "3 characters" (`MIN_ADDRESS_CHARS`, `SUGGEST_MIN_LENGTH`): one rule, one place
- `contactChange` compares `oneLine` of both names: an old name with a tab, not touched, is not sent
- A login name of such characters only reads as empty: "Enter your email or username"
- A logo file whose name has nothing left is sent as `logo`, so a good picture is not refused for its name
- An installed phone app that sends such a character gets a 400 until it updates: rare, the form stays filled

## Other open PRs

- #899 changes other lines of `contract/jobs.ts` and `files.ts`; #900 and #902 of `contract/identity.ts` and
  `openapi.yaml`: change only the lines above; on a conflict run `pnpm contract`
- #901 holds `business-page.test.ts` and `BusinessEditScreen.tsx` of the phone's business settings: don't touch
  them; the B602 tests go in `reuse-and-text.test.ts`
