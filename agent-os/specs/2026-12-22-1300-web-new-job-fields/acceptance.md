# Acceptance: Web New job gets the phone's missing fields (B366)

Takes over "Web New job, same as the phone (B366)" of `2026-12-22-0900-ux-review`. Sources:
`reference/product-spec.md` F1 (PS: "unit/gate/parking", "Urgent toggle", "lead source (Google,
Yelp, repeat, referral, other)", "notes", "draft autosaves") and `reference/v0-acceptance.md` F1
(V0: only phone, address and job type are required; a problem is marked in place; an unsent draft
comes back).

## Fields

- [ ] Given the New job drawer, when it opens, then the Customer card ends with "Apt, gate, parking"
      after Address, the Job card has Urgent (off), "Where did they find you?" (none chosen) and
      "Notes for the tech" after When, in that order, and Who gets it stays the last card (PS)
- [ ] Given "Where did they find you?", when it shows, then its choices are Google, Yelp, Repeat,
      Referral and Other; pressing one chooses only it, and pressing it again clears it (PS)

## Sending

- [ ] Given all four are filled, when Create job is pressed, then `createJob` gets `urgent` true, the
      `notes`, the `leadSource`, and `address` as "412 7th Ave · Apt 4B" (PS)
- [ ] Given all four are left alone, or the apt note and notes hold only spaces, when Create job is
      pressed, then the job is sent with `urgent` false, the address alone, and no `notes` or
      `leadSource` (V0)
- [ ] Given a picked address suggestion and an apt note, when Create job is pressed, then `placeId`
      is still sent (PS)
- [ ] Given an apt note and no address, when Create job is pressed, then no request is sent and
      Address shows "Required" (V0)
- [ ] Given the API refuses `address` or `notes` (400 `validation_failed`), when the answer comes
      back, then its message shows under Address or under Notes for the tech (V0)

## Shared joining rule

- [ ] Given a street and an apt note, when `addressWithNote` joins them, then it gives
      "<street> · <note>", both trimmed; a blank note gives the street alone (PS)

## Draft

- [ ] Given a draft with the four fields filled, when the drawer is closed and opened again, then
      they show as they were (V0)
- [ ] Given a draft saved before these fields, when the drawer opens, then what was typed shows, with
      Urgent off and the other three empty (V0)

## Permissions

No new line: the drawer still needs `job.create`, and the API checks it. The tests of B156 and B390
already cover who sees the drawer and that a draft never opens for another person or business.

## Out of scope

- The short form, the "Add price, notes or source" link and the new wide drawer (B380)
- Pick techs, Assign one tech and I'll take it on web
- The four fields in Edit job, and showing them in the web job drawer (B370)
- An API field of its own for the apt note. A known customer's last address already holds the old
  note ("412 7th Ave · Apt 4B") and fills Address whole, as on the phone
- New lead sources, or a list per business
