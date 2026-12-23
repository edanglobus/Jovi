# Shape: UX review of web and phone

Asked by Edan on 2026-12-22: look at the whole product the way a top UX designer would, and say
where it can help people more. Not a new look: everything stays Ledger v4.4 (ADR 0022).

Status: **all 8 approved by Edan, 2026-12-22**. Pictures: `design/v4/ux-review/`. Drawn in Figma page "08 New look · v4", section "UX review ·
before and after · approved 2026-12-22" (331:2894), file https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk .
Method: the v4.4 drawings, the synced `design/` screens and the code on `pre-develop`
(56b3ec46), judged against the job each person is doing. No user tests yet: try these with the
pilot owner and one tech.

## The rule behind every change

A screen answers the person's first question, then puts the button that acts on it in the same
place. Counts and links come after.

## Ranked changes (approved)

| #   | Screen               | Found today                                                                                                                        | Change                                                                                                             | Value  | Effort | Figma after | Lands in   |
| --- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ | ------ | ------ | ----------- | ---------- |
| 1   | Owner Today, phone   | No v4 drawing. Rows show no customer; a job with no tech can't be tapped; the only action is Cancel                                | "Needs you" list, one button per row (Assign, Call, Review), then each tech and what they do now, then later today | High   | Medium | 331:2971    | B352       |
| 2   | Assign a tech, phone | After a job exists, assign and resend are web only                                                                                 | Sheet "Who should take it?": free or busy at that time, jobs today, Assign, or offer to all free techs             | High   | Medium | 331:3092    | B376, B377 |
| 3   | Tech job page        | Built: owner's notes, custom fields, price and time are missing. v4.4 drawing: no notes, and only "Close the job"                  | Steps (Accepted, On the way, Arrived, Closed), "Know before you go", one next button                               | High   | Low    | 334:3130    | B369, B378 |
| 4   | Close the job        | Built in 3 steps. v4.4 drawing is one page but drops "Who got the money", which the balance needs, and Zelle                       | One page: amount, method, who has the money, parts, photo, then "You keep" and "You give"                          | High   | Medium | 334:3272    | B353       |
| 5   | Tech Today           | Built: offers say only "New job offer" and a time; the current job is behind My schedule. v4.4: the offer is last, with no buttons | Offer on top with Pass and Accept; next job with "On my way", which also opens directions                          | High   | Medium | 334:3428    | B352       |
| 6   | New job              | One long form on both                                                                                                              | Phone, address, job type, when, who. Price, notes, source, email and length under one link                         | Medium | Medium | 331:3368    | B379, B380 |
| 7   | Money                | Phone opens with links; balances are below them                                                                                    | Who owes you, Settle up on each row, then This month and History                                                   | Medium | Low    | 331:3241    | B381, B347 |
| 8   | Web Today            | Built rows are read-only. v4.4 adds buttons, but "Needs attention" is the smallest card                                            | Day in one line, Needs you and Your techs side by side, then the schedule                                          | Medium | Low    | 334:3648    | B346       |

## Rules for the build

- **Needs you** order: late tech, no tech, not closed from an earlier day, questions on a line,
  balance on settle-up day. Nothing to do: one calm line, "Nothing needs you right now"
- **Late** = the start time passed by 15 minutes and the job is still accepted. The existing stuck
  mark (60 minutes on the way) also counts. Text says who and how long
- **Free at that time** uses the same overlap check as the calendar. Busy techs stay in the list
  and can still be picked, with the overlap dialog
- **Call** shows only when the person has a phone number saved
- **Who has the money** starts from the method as today (cash, check, Zelle, Venmo: tech; card:
  business). The numbers under it come from the API preview, never from the app
- The offer still hides the address and phone until Accept. Job type, area, distance and time only
- Same parts and same order on web and phone
- The quoted price on the tech job page (B369) is for a job the tech holds. It never shows on an offer
- List groups follow the table title rule (Figma 335:3896): 16 px Semi Bold heading on a gray/100
  band inside the card, row names Medium

## Small fixes that don't wait (backlog B366-B370)

Web New job misses urgent, notes, lead source and apt note; job answers miss the custom field
names; the tech's own rows in Jobs open nothing; the tech job page hides what the API already
sends; the web job drawer hides custom fields and its phone number is plain text.

## Looked at and left alone

Jobs table (its own proposal, B345), calendar week and assign, estimates, invoices, get started,
delete account, log in, settle-up detail.

## Later ideas, not proposed now

Show the tech's likely share on an offer (Edan: does a tech see the price before accepting?), one
search box for jobs and customers from any web page, undo after closing a job.

## B353 as built (2026-12-23)

- The amount is typed on the phone's own number keys, so the page fits on one screen; our number pad is gone
- "The business" is said instead of its name: a tech's job read holds no business name (B378)
- Under the split the note says "$12.00 back for parts, plus 35%: $60.55", all from the API, as on the web (B321)
- The customer's email (B133) stays, under the split; the drawing has no place for it
