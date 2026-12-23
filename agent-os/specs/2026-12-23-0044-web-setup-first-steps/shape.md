# Shape: web setup, steps 1 to 3 (B322)

Parent spec, approved by Edan on 2026-12-22: `../2026-12-22-2340-setup-and-business-settings` ("The five
steps", "Web layout", "Web setup, steps 1 to 3 (B322)"). Pictures: `design/v4/onboarding/web-setup-1-trade.png`,
`web-setup-2-business.png`, `web-setup-3-jobs-and-prices.png`. Trade packs, `JobTypeIcon` and the confirm
call: `../2026-12-23-0043-trade-packs` (B471, merged). No API change, no table.

Today: step 1 asks name and phone in a small card and always loads the locksmith pack. Step 2 is a table inside
the sidebar with a tech share column. Step 3 is the invite card.

## Pages and addresses

All three are bare pages (no sidebar), under the root route.

| Step | Address                                       | Who gets it                                                                       |
| ---- | --------------------------------------------- | --------------------------------------------------------------------------------- |
| 1    | `/setup`, and any other path                  | Signed in with no business (the gate, as today). With a business: to Today        |
| 2    | `/setup/business?trade=<key>&businessId=<id>` | No business yet: makes the business with this id. Business in the token: edits it |
| 3    | `/setup/job-types?businessId=<id>`            | As today (B291): the business in the search, else the only one, else Today        |

- Continue on step 1 makes the id (UUIDv7) and puts it with the trade in the address. So a reload on step 2
  keeps the trade, and sends the same id again: one business, never two.
  Back keeps the id in the address (`/setup?businessId=<id>`), and `/setup` reads it, for a reload there
- Step 2 with a missing or unknown `trade` and no business shows step 1. A trade with no `businessId` gets a new id
- `businessId` in the token with `business.manage`: step 2 shows the saved name, phone and logo. Not in the token,
  and the person has another business: Today. Setup never makes a second business
- A 409 `business_id_taken` puts a new id in the address and shows the retry line

## Step 1, trade

Tiles from `tradePackKeys` in order, one pick (radio group), icons by `JobTypeIcon`. Continue with no pick:
"Pick the work you do most." and nothing moves. Nothing is saved. Back from step 2 keeps the pick, the name,
the phone and the logo.

Preview: a phone with New job and the first seven names of the pack. Before a pick: seven gray lines.
Something else: "You add your own in step 3."

## Step 2, business

Fields: name, phone, logo (optional). The checks are today's `checkSetUp`. Order on Continue:

1. `createBusiness` with the id, name, browser zone, picked `tradePack`, 35% (as today)
2. Refresh the session, so the token holds the business
3. `updateBusinessDetails` with the phone. Also the name, when the answer of 1 has another name: an earlier try
   saved it and a repeat of the id changes nothing
4. The logo, if one was picked: start, PUT, finish. At most 20 seconds
5. Step 3

A failure in 1 to 3 keeps the page and what was typed, with one line; Continue again starts at 1 with the same
id. The page stays through the refresh (`holdSetUpPage`, as today). A failed or slow logo never blocks: step 3 opens and says
"Your logo isn't saved yet. You can add it in Settings.", or "Your logo may not be saved. Check it in Settings." when the last
call got no answer.

The picked file is checked at once (PNG or JPG, 2 MB, Settings' lines), shown on the form and the receipt from
the browser's own copy, and sent only on Continue. Remove drops it. A saved logo shows with Replace; removing it is in Settings.

Once the business exists (1 answered, or it is in the token): no Back. **Finish later** shows when the token holds it, and goes
to Today. Continue then sends only the fields that changed, and a newly picked logo.

Preview: the receipt with the typed name and phone, initials or logo, "Thanks, Sarah.", an example job and
$300. Empty name: "Your business". Empty phone: no phone line. The job is the picked pack's first, else "Leak repair".

### Another trade after the business exists

The API keeps the first pack (B471). What the owner sees:

- **The page knows it exists** (1 answered): there is no Back. The browser's own back button also shows step 2, not the trades
- **The answer of 1 was lost**: Back is still there, as nobody knows it was saved. They pick another trade and press Continue.
  The same id goes out and the API answers the first pack's job types. When the answered keys are those of
  another pack than the picked one, step 3 shows that list under: "Your business was already saved with the
  Locksmith job list. Untick what you don't do and add your own."
- **First pick was Something else**: there was nothing to keep, so the new pack loads and no line shows

## Step 3, jobs and prices

One row per live job type (`listJobTypes`): a tick, the name, usual price from and to in dollars. Renaming
is in Settings now. "+ Add your own" adds a ticked row with a name field, focused. An empty list ("Something else") opens with one such row.
An unticked row hides its prices, is not checked, and gets them back when ticked again.

Continue checks every ticked row at once (`nameLine`, `priceLine`), then sends one at a time, in this order:

1. changed prices, in row order (`editJobType`)
2. added rows (`addJobType`, one Idempotency-Key per row, icon `wrench`, 60 minutes)
3. unticked rows (`archiveJobType`). Last, so a failure before it takes nothing away
4. `confirmGetStartedSetup`, 5 seconds at most, a failure never blocks (B488, as today)

It stops at the first failure and shows its line; a retry sends only the rest. An archived row leaves the list. An added row
that is empty or unticked is skipped; if its add got no clear answer, the list is read and it is archived when it did land. No ticked row with a name: "Pick at least one job type." (New job needs one).

A type changed or removed somewhere else (404): the list is read again and shown with "Your job types changed. Check them and press
Continue again." Prices typed on the types still there stay.

**Where Continue goes until B472**: `/setup/invite?businessId=<id>`, today's invite card, after the confirm. The 35%
tech share is still saved without asking until then, and can be changed in Settings. B472 puts its step 4 in
between and moves the confirm there.

**Finish later** goes to Today and sends nothing, no confirm either. **Back** goes to step 2 with the saved
business. The typed rows wait in the `QueryClient` under the business, so they survive Back, are
gone after Continue, Finish later or a reload, and never reach the next person (B390).

Preview: New job with example phone and address, up to three ticked types as chips and More when there are others. The picked
chip is the row touched last, else the first. Under it "You usually charge $150 to $400", only for a right price.

## Step count

The pictures say "of 5". Until B472 there are four steps, so the web says "Step 1 of 4" with four bars, and the
invite "Step 4 of 4". One constant, `SETUP_STEP_COUNT` in `setup-steps.ts`; B472 makes it 5.

## Look

- Left the form (480 px wide, starts at the top), Back bottom left, Continue bottom right, Finish later top right. Right the warm panel
- The panel is a picture: hidden from screen readers, not in the page under 900 px. It sticks while a long list scrolls
- Under 600 px a row of step 3 puts its prices under the name. No sideways scroll at 390 px

## New and moved parts

| Part                                                              | Where                                                                                                                        |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `StepPage`, `ChoiceTiles` (radio tiles), `PhoneFrame`             | New in `@jovi/ui/web`, each with a story and a test                                                                          |
| `PreviewPanel` (headline over the warm panel)                     | New in `@jovi/ui/web`, taken out of `PhonePreview`; log in looks the same                                                    |
| `fileProblem`, `fileSize`, the start, PUT, finish steps of a logo | `settings/hooks/use-business-logo.ts` to `ui/business-logo.ts`; the session run check moves with it                          |
| `LogoTile`, `ReceiptPreview` and their CSS                        | `settings/components` to `features/ui`. New props for thanks, paid with and questions; Settings looks the same               |
| `saveJobType`, `stopOffering`, `usualPrice` and their types       | `settings/job-types.ts` to `ui/job-type-save.ts`. Setup passes no share, so none is sent                                     |
| Their words                                                       | `settings.logo.*`, `settings.preview.*`, `settings.jobTypes.priceFrom` and `priceUpTo` to `logo.*`, `receipt.*`, `jobType.*` |

Setup's own `changesOf`, `send`, `failureOf` and the tech share column go. `features/setup` and
`features/settings` never import each other.

## First load

345,968 of 350,000 bytes on this branch before the work. Steps 1 and 2 leave the first load whole, not only the
tiles: the root route gives the gate a page loaded with `import()` inside `Suspense` (`LoadingState`). A file that is gone shows the
router's `PageError`. Only `setup-steps.ts` (paths, search, checks) may stay in it. The packs
(`tradePacks`), `JobTypeIcon` and the previews never may. The size is checked in CI (350,000 bytes at most).

## Existing tests that change

| File                                                     | Change                                                                                                                                |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `features/setup/set-up.dom.test.tsx`                     | Goes through step 1 first; new title and words; `tradePack` is the pick; done opens step 3. Retry, hold and one id lines stay         |
| `features/setup/job-types.dom.test.tsx`                  | No sidebar or table; pack names are text; "Step 3 of 4"; `+ Add your own`. Save, business pick and confirm lines stay                 |
| `features/setup/job-types-steps.test.ts`                 | Rows with a tick; changes and failures are now the shared `job-type-save`                                                             |
| `features/setup/job-type-tech-share.dom.test.tsx`        | Removed with the column (the picture has none). Settings, Job types edits the share, tested in `settings/job-types-save.dom.test.tsx` |
| `features/setup/setup-invite.dom.test.tsx`               | Subtitle "Step 4 of 4"                                                                                                                |
| `router.test.ts`                                         | `/setup/job-types` is bare; `/setup` and `/setup/business` added                                                                      |
| `features/settings/hooks/use-business-logo.dom.test.tsx` | Imports only. Settings' other tests stay as they are and must pass                                                                    |

## Small choices (Claude's, easy to change)

- At least one job type to go on; Finish later is the way out without one
- Names from the pack are not edited in setup, as drawn
- Before a pick the preview is gray lines, not some trade's list

## Touches

`apps/web/src/features/setup`, `apps/web/src/features/settings` (parts move out), `apps/web/src/features/ui`,
`apps/web/src/routes`, `apps/web/src/router.ts`, `apps/web/src/i18n`, `apps/web/test`, `apps/web/AGENTS.md`,
`packages/ui/src/web`, `packages/ui/AGENTS.md`. Tables: none.
