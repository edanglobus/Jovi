# Shape: send offers to free techs only (B501)

From the review of #768 (B380): the web filters the techs itself and sends again after a refusal.
`../2026-12-23-0017-web-new-job-short/shape.md` planned this move to the API. No table, no new route,
no new words on screen.

## Contract: `POST /v1/jobs/{jobId}/offers` (`sendOffers`, `job.assign`)

Body `{ businessId, techIds?, only? }`. `only` is new and optional:

| `only`          | Asked: the listed techs, or everyone else when there is no list                      |
| --------------- | ------------------------------------------------------------------------------------ |
| left out        | As today. One listed tech who can't get an offer refuses the whole send (400)        |
| `free`          | Those who take offers and have no other job at this job's time. The rest are skipped |
| `taking_offers` | Those who take offers, busy or not. The rest are skipped                             |

- **Busy** is `jobs.tech_busy_job_ids`, the rule of `getFreeTechs` (`overlapMinutes` 0) and `assignJob`
- Answer 201 `{ job, offers, askedTechIds, skipped: [{ techId, reason }] }`. `offers` stays every offer
  of the job. `askedTechIds`: techs of this send who hold an open offer after it, also one sent less
  than 1 minute ago (no second push, B309). Filled for every send. `skipped` is `[]` without `only`
- `reason`, the first that fits: `not_a_tech` (not an active member who can accept; the same for an
  unknown id and another business's person), `answered` (this job's offer is `declined`,
  `handed_back`, `accepted` or `canceled`; a send never reopens those), `busy` (only with `free`),
  `unavailable`
- **Nobody left**: 409 `no_techs`, nothing saved, no event, the job stays as it was. This is what the web
  shows today when its own filter leaves nobody. No names in the 409: `getFreeTechs` has them
- 404, 409 `job_not_open` and 403 as today. `techIds` stays 1 to 50; a double id counts once
- The caller: never in "everyone else", so never in `skipped`; listed by hand, they are asked as today

**Who may know why.** `job.assign` holders already get busy techs from `getFreeTechs`, and the 400
already tells them that a tech they listed takes no offers. The full list of those techs needs
`job.view_all` (B149), so an unlisted `unavailable` tech is in `skipped` only for a caller who holds it,
checked live. Without it the entry is left out and nothing stands in its place.

**Why the refusal does not become a skip for old callers.** Three screens live on the 400: the web's
Resend and Send to N free techs mark the refused rows from `techIds.<n>`, and the phone's Pick techs
keeps the ticks and shows the words. With a 201 they would say "sent" and hide who was left out.

## Database

Migration `20261223231000_offers_free_techs_only.sql`, from the body in `20261220223000`:

- New `dispatch.send_offers(business uuid, job uuid, techs uuid[], only_who text)`, no default on
  `only_who` (a default makes 3-argument calls ambiguous). Same checks and lock order; unknown
  `only_who` raises. Answer adds `asked_tech_ids` and `skipped`
- `send_offers(uuid, uuid, uuid[])` stays and calls the new one with null: the running API uses it
  during a deploy, and every pgTAP file does
- Both are definer functions with `search_path = ''`; execute for `jovi_api` only
- No table or index change. `OffersSent` is written on `sent`, as today

## API (`modules/dispatch`)

`offers.repo.ts` passes `only` and reads the new keys; `SendOutcome` and `sendOffers` carry them. The
contract has `.default([])` on the two answer fields so the API compiles before it fills them; the
green step takes both defaults out (`pnpm contract` again), so a forgotten field can't read as "nobody".

## Web (`features/new-job`)

| All free techs             | Today                                          | Then (one `sendOffers`)                    |
| -------------------------- | ---------------------------------------------- | ------------------------------------------ |
| Now, board read            | the ids on screen; a 400 reads the board again | the ids on screen, `only: "taking_offers"` |
| Later, board read          | `getFreeTechs`, own filter, then the ids       | no `techIds`, `only: "free"`               |
| No board, any time         | no `techIds`                                   | the same, no `only`                        |
| Now, nobody free on screen | nothing sent                                   | the same                                   |

- **Now uses `taking_offers`, not `free`**: the row says "Free until 3:30 PM" for a tech whose next job
  may overlap this one. The button counts them, so they must still get the offer
- **No board stays wide**: its approved line is "It goes to every tech who takes offers."
- Out of `dispatch.ts`: `find_free`, `leaveOut`, the board read and the second send; out of `who.ts`:
  `leaveOut`. `freeNow` stays: it is what the list shows. The answer's `skipped` is not shown, as today's
  second send says nothing either
- The API serves the web build, so a new page never meets an API without `only`. An old open tab keeps
  working: `getFreeTechs` and a send without `only` do not change

## Later, not here

PR 805 (B377, phone sheet) can send its ids with `only: "free"` and read `askedTechIds` for "Offered to
2 techs" and `skipped` for the row marks, in place of its 400 handling. The web's job panel can too.
