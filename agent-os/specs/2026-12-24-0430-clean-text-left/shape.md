# Shape: fix(api): odd characters refused in the texts left [b571]

Follow-up of B552 (`2026-12-23-2045-job-text-and-lock-guard`, #847): the same rule for the texts it left out.
A NUL or half an emoji ends as a 500 or is saved broken; other control characters hide text. Now 400
`validation_failed` on the field. No new route, error code, table, permission or migration.

## The contract (inputs only)

Rules from `contract/text-inputs.ts`: `cleanLine` (one line) and `linesInput(max)` (tabs and lines stay,
every break is `\n`). Trim first; lengths don't change.

| Field              | Routes                                                                 | Rule                                    |
| ------------------ | ---------------------------------------------------------------------- | --------------------------------------- |
| `reason`           | `handBackJob`                                                          | `linesInput(300).min(1)`                |
| `reason`           | `correctJobAmount` (`correctionReasonSchema`)                          | `linesInput(300).min(1)`                |
| `note`             | `createFixRequest`                                                     | `linesInput(500)`, still nullable       |
| `lines[].text`     | `createEstimate`, `editEstimate` and the invoice routes with its lines | had controls, gets halves: `cleanLine`  |
| `note`             | the same routes (`customerNote`)                                       | had controls, gets halves: `linesInput` |
| `text`             | `sendFeedback`                                                         | had controls, gets halves: `linesInput` |
| `screen`, `device` | `sendFeedback`                                                         | had controls, gets halves: `cleanLine`  |
| `name` (business)  | `createBusiness`, `updateBusinessDetails`                              | `cleanLine`                             |
| `name` (team)      | `createInvite`, `signUp`                                               | `cleanLine`                             |

- `estimates.ts` exports its own `linesInput` (the priced lines). Rename it `pricedLinesInput` there and in
  `invoices.ts`, so one name means one thing
- **Answers stay as they are**: `fixRequestSchema`, `estimateLineSchema`, `estimateSchema`, invoices, business,
  invite and member names, correction lines. They have their own `z.string()`, so an old row is still read

## Saved and older text that goes through a changed rule

Checked every `parse` and `safeParse` in the apps and `packages/shared`, and every place that sends a saved text:

| Place                                                        | What                                                                                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| Phone saved closes (`tech-job/close-outbox.ts`)              | Not touched: they hold a `closeJob` body only, and none of its fields change                           |
| Phone saved jobs (`my-schedule/saved-reads.ts`)              | Not touched: an answer schema                                                                          |
| Sign up in progress (phone `email-login-draft.ts`)           | Memory only, made by `signUpDetails`, which now cleans                                                 |
| **Accept and pay** (web `money/accept.ts` `acceptReason`)    | Sends the tech's saved note as the reason: an old note would get a 400. The cut to 300 can halve emoji |
| **Estimate and invoice forms** (`shared/src/priced-form.ts`) | An old line or note is loaded, checked with the input rule and sent whole: Save would say "invalid"    |
| `holdsBody` (web `estimates.ts`, `invoices.ts`)              | Runs the saved draft through the same check, so cleaning there covers it                               |

## Where the apps clean

| Text                      | Place                                                                                                                           | Helper       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| Hand-back reason          | phone `tech-job/hand-back.ts` `handBackReason`                                                                                  | `cleanLines` |
| Correction reason         | web `jobs/correction.ts` `correctionToSave` (blank check), `jobs/hooks/use-correction.ts` `onSave`                              | `cleanLines` |
| Accept and pay reason     | web `money/accept.ts` `acceptReason`: clean first, and again after the cut                                                      | `cleanLines` |
| Fix request note          | phone `money/question-line.ts` `askFixFlow`                                                                                     | `cleanLines` |
| Estimate and invoice text | `shared/src/priced-form.ts`: `readText`, `readNote`, `isBlankPricedLine`                                                        | both         |
| Feedback text, device     | `shared/src/feedback-steps.ts` (`cleanText` goes away), `help.ts` `cleanDevice` (clean after the cut)                           | both         |
| Business name             | web `setup/business-steps.ts` (three places), `settings/business-details.ts` `checkName`, `settings/components/ContactRows.tsx` | `oneLine`    |
| Invite name               | web `ui/invite.ts` `checkInvite`; phone `team/invite-flow.ts` `pressSend`                                                       | `oneLine`    |
| Name at sign up           | `shared/src/auth/email-login.ts` `checkSignUpForm`, `signUpDetails` (both apps)                                                 | `oneLine`    |

The web `ui` folder has a style also named `oneLine`: import the text helper from `@jovi/shared`.

## Our defaults

- Correction, hand-back and fix request texts keep tabs and line breaks, as cancel reasons do
- A text with nothing left after cleaning is blank: the field's own "missing" line shows, a note is left out, and
  Accept and pay sends the ask's reason words
- An estimate or invoice text with such a character is cleaned on save, no longer refused as "invalid"
- Feedback puts a space where a control character was, as every other text does; it used to close the gap. Two
  tests (`help.test.ts`, `help-page.dom.test.tsx`) expect "second" and now expect "sec ond"
- An installed phone app that sends a tab in an invite or sign up name, or a control character in a hand-back reason
  or a fix request note, gets a 400 until it updates: rare, and the form stays filled

## Other open PRs

- #879 changes other lines of `contract/identity.ts` (tax rate): change the `name` lines only
- #877 holds `hand-back.routes.db.test.ts` and `fix-requests.routes.db.test.ts`; #871 `correction.test.ts` and
  `use-correction.dom.test.tsx`: new tests go in new files
- Nothing here is in phone customers, business settings, calendar, today, or API documents
