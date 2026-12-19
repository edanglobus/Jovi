# Acceptance: New job "Who gets it" (B79)

Source: `reference/product-spec.md` F1 (assign: send to all, pick techs, direct assign without
accept, "I'll take it"; button "Send job"; "Sent to 3, waiting"), F2 (owner picks one tech,
several, or all; first to accept wins), `reference/v0-acceptance.md` F2 ("Direct assign gives
the job to the tech with no accept step", "A disabled tech gets no offers") and the approved
designs in `shape.md`. The app has no component test runner: lines test the feature logic
(`features/new-job/*.test.ts`).

## Who gets it on the form

- [ ] Given an owner with `job.assign` and `job.accept`, when New job opens with a new draft, then Who gets it shows Send to all (selected), Pick techs and I'll take it, and the button reads "Send job"
- [ ] Given a draft with a tech from a calendar slot, when New job opens, then Assign directly shows selected with the tech's name; its X selects Send to all
- [ ] Given Pick techs is chosen, when the app is closed and opened again, then the draft comes back with Pick techs chosen
- [ ] Given a draft saved before this change, when New job opens, then it loads with Assign directly if it has a tech, else Send to all

## Send to all

- [ ] Given Send to all, when the owner taps Send job, then Create job is sent, then `sendOffers` for the new job with the same `businessId` and no `techIds`
- [ ] Given `sendOffers` answers 201 with three offers, when it lands, then New job closes to Today and Today shows "Job sent · Offered to 3 · waiting"
- [ ] Given `sendOffers` answers 409 `no_techs`, when it lands, then New job says the job was created but no tech is available to take it, with Done
- [ ] Given Create job succeeded and `sendOffers` failed offline, when the owner taps Try again, then only `sendOffers` is sent again (no second job)

## Pick techs

- [ ] Given Pick techs, when the owner taps Send job, then Create job is sent, then the Pick techs step loads `getFreeTechs` for the new job
- [ ] Given the answer lists the owner, Dani (free) and Mike (one clash ending 3:30 PM), when the list shows, then only Dani "Free now" and Mike "On a job · done about 3:30" are rows, none ticked, and the button is off
- [ ] Given a scheduled job and a tech with no overlap, when the row shows, then it reads "Free then"
- [ ] Given Dani and Mike ticked, when the owner looks at the button, then it reads "Send to 2 techs"; with only Dani it reads "Send to 1 tech"
- [ ] Given Dani and Mike ticked, when the owner taps Send to 2 techs, then `sendOffers` is sent with `techIds` [Dani, Mike]; 201 closes to Today with "Job sent · Offered to 2 · waiting"
- [ ] Given `sendOffers` answers 400 `validation_failed` for a tech, when it lands, then the API's message shows under the button and the ticks stay
- [ ] Given `sendOffers` failed offline, when the owner taps Send again, then only `sendOffers` is sent (no second job)
- [ ] Given the X on Pick techs, when it is tapped, then no offer is sent and the sheet closes to Today
- [ ] Given `getFreeTechs` is loading, fails, answers offline, or lists no one but the owner, when the step shows, then it shows the designed Loading, Error ("Offer recipients couldn't load", Try again), Offline ("You're offline", Check connection) or Empty ("No eligible technicians") state; Try again and Check connection load the list again

## I'll take it

- [ ] Given I'll take it, when the owner taps Send job, then Create job is sent, then `assignJob` with the owner's own id as `techId` and `allowOverlap` false; 200 closes New job
- [ ] Given `assignJob` answers 409 `tech_busy`, when it lands, then the overlap dialog reads "You're busy then" and "Take it anyway"; "anyway" sends `assignJob` again with `allowOverlap` true and no second Create job

## Assign directly (calendar slot, B137 unchanged)

- [ ] Given Assign directly with Mike, when the owner taps Send job, then Create job then `assignJob` with Mike's id is sent, and the B137 overlap dialog and retry still apply

## Permissions

- [ ] Given a person with `job.create` but without `job.assign`, when New job opens, then no Who gets it shows, the button reads "Create job" and only Create job is sent
- [ ] Given an owner with `job.assign` but without `job.accept` there, when New job opens, then I'll take it is not shown
- [ ] Given a person in businesses A and B creating in B, when offers or the assign are sent, then they name business B and `getFreeTechs` asks with B
- [ ] Given a person without `job.assign` who still sends `sendOffers` or `getFreeTechs`, when it lands, then the API answers 403 (unchanged; covered by the dispatch and free-techs route tests)
- [ ] Given a disabled tech, when the owner picks techs, then that tech is not in the list (B145 `getFreeTechs`, unchanged)

## Out of scope

- Assign directly without a calendar slot tech: no approved screen picks one tech (needs Edan)
- Undo on the Job sent toast: Edan #219, Undo pulls offers or assignment back to Unassigned, no reason (row B233)
- Distance and "Off today" on Pick techs rows (no location or availability in `getFreeTechs`)
- Today card Choose a tech and Resend; business picker (B80); edit and cancel (B85)
- Any API, contract or table change
