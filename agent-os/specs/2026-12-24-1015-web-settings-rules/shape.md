# Shape: the web's business settings rules come from `@jovi/shared` (B583)

B476 moved the web's settings rules down to `packages/shared/src/business-settings-rules.ts` for the phone. The web kept its
copies while open PRs held its files (`../2026-12-24-0400-phone-business-settings/shape.md`). Those are in, so the copies go.
A refactor, but for the business name: there the two differ, and the approved rule wins. No word, API, contract, table or
permission change.

## The copies, compared

| Rule                             | Web's copy                                                                    | Shared                                        | Differs            |
| -------------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------- | ------------------ |
| Name                             | `business-details.ts` `checkName`; `business-steps.ts` `NAME_MAX` and a check | `isBusinessName`                              | **Yes, see below** |
| Longest name                     | `business-details.ts` `NAME_MAX_LENGTH`                                       | `BUSINESS_NAME_MAX_LENGTH`                    | No, 80             |
| Phone, blank is right            | `business-details.ts` `checkPhone`                                            | `isBusinessPhone`                             | No                 |
| Missing address parts            | `business-details.ts` `checkAddress`                                          | `missingAddressFields`                        | No                 |
| Address as sent                  | `business-details.ts` `addressBody`, `DEFAULT_COUNTRY`, `AddressForm`         | `addressBody`, `AddressForm`                  | No                 |
| Place search and cards           | `business-details.ts` `PLACE_SEARCH_*`, `placeSearchText`, `placeCards`       | the same names                                | No                 |
| US zones, the list               | `business-details.ts` `US_ZONES`, `zoneOptions`                               | `US_ZONES` (a key, not a word), `zoneOptions` | No                 |
| Typed share, step                | `ui/tech-share.ts` `shareOf`, `SHARE_STEP`; `stepPercent` in `ShareStep`      | `shareOf`, `stepShare`                        | No                 |
| Who has a set share, who follows | `settings/tech-share.ts` `setShares`, `ownerFollows`, every tech set          | `shareFacts`                                  | No                 |

`use-team-rows.ts` holds only reads and the save, no copy: it does not change.

## The name: three rules today

| Typed name                   | API (contract, SQL) | Web Settings              | Web setup | Shared (phone) |
| ---------------------------- | ------------------- | ------------------------- | --------- | -------------- |
| Only control characters      | no                  | no                        | no        | **yes**        |
| 80 letters and half an emoji | yes, once cleaned   | yes                       | yes       | **no**         |
| 41 to 80 emoji               | yes                 | yes                       | yes       | **no**         |
| Over 80 characters           | no                  | **sent**, the API says no | no        | no             |

**Chosen: the API's rule**, in `isBusinessName`: `oneLine` first (approved in B571, `../2026-12-24-0430-clean-text-left/`), then
1 to 80 characters, an emoji counts as one, as the contract and the SQL count. So `isBusinessName` changes. Web Settings now
says "Use 1 to 80 characters." itself, the line it shows today after the API's 400. The phone calls the same function, so it stops refusing a good name
and says the line for a name of control characters before it sends. No phone file changes.

## Words that differ from the phone's: all stay

Words stay in each app (`constants-and-text.md`), each from its own approved spec and picture. The web's do not change.

| Where               | Web                                                      | Phone                                                |
| ------------------- | -------------------------------------------------------- | ---------------------------------------------------- |
| US zone             | "Central Time, Chicago"                                  | "Central", and the city apart                        |
| Another zone        | its generic name and city                                | its city                                             |
| Example job         | "On a $300 job with $40 in parts", then a sentence       | "A $300 job with $40 in parts", then a bar and lines |
| What a share counts | "Counts for jobs closed from now on. ..."                | the same, and "Closed jobs don't change."            |
| Setup's name        | "Enter the business name.", "Use at most 80 characters." | no setup on the phone yet (B473)                     |

## The change

- `packages/shared/src/business-settings-rules.ts`: `isBusinessName` as above; the note that the web keeps copies goes
- `settings/business-details.ts`: `checkName`, `checkPhone`, `checkAddress` and `zoneText` keep their names and only pick
  words. The copies go; `ContactRows`, `DayRows`, `GoogleRow`, `use-place-search.ts` and `use-business-details.ts` import from `@jovi/shared`
- `settings/tech-share.ts`: `setSharesText` and `shareCountsText` ask `shareFacts`
- `setup/business-steps.ts`: `checkBusiness` says the name is missing when `oneLine` leaves nothing, else asks `isBusinessName`; `NAME_MAX` goes
- `ui/tech-share.ts`: `shareOf` and `SHARE_STEP` go, also from the `ui` door; `ui/ShareInput.tsx` asks `shareOf` and `stepShare`.
  `TeamRows`, `TechsForm`, `setup-techs-page` and `use-setup-techs` import `shareOf` from `@jovi/shared`
- `apps/web/AGENTS.md`: `shareOf` is no longer `features/ui`'s

## Stays in the web

- `stepPercent` (`ui/percent-step.ts`): the steppers by 1 of jobs, team and invites, not the business's share
- Setup's phone: needed there and US only (`toUsPhone`, B322). `isBusinessPhone` lets it be blank: never swap them
- `ShareChoices`, `EXAMPLE_WORDS`, `exampleShares`: drawing and money as text; the split is already `exampleSplit`
- `addressForm`, `isSameAddress`, `addressLine`, the tax rate, and the tech count of the Team row: no shared rule for them

## Tests

- **Pins**: green before and after, at the edges the old tests leave out
- **Red**: `@jovi/shared` mocked with `importOriginal`, one rule or constant with another answer; the web must show it. Each file with a mock is a
  file of its own. The name's own red lines need no mock
- Every test in `settings`, `setup`, `features/ui` and the phone's `business-settings` stays as it is
