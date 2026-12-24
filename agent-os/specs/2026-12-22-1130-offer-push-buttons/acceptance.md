# Acceptance: Accept and Can't buttons on the job offer push (B361)

Each line becomes one test with the same words (vitest; fake `fetch` in the API, fake `PushDevice`,
session and API calls on the phone). The source is in brackets: `PS` product-spec, `VA`
v0-acceptance, B73, B359 and B15 their approved specs, `phone` a platform limit in `shape.md`.

**Android shows no buttons in any state today**: a push that arrives with the app in front is not
shown at all until B389, and with the app closed or behind it has no buttons (#660). **iPhone
buttons are not proven** until a real phone runs them (B326): the lines below pass on fakes.
Correction (B389): in front the package shows the push by default, see that `shape.md`.

## The push (API)

- [x] Given a `job_offer` push, when it is sent, then each message has `categoryId` `job_offer` [PS F2 "Accept / Can't", "notification actions"]
- [x] Given a push of any other category, when it is sent, then it has no `categoryId` [PS F2: only offers have the buttons]
- [x] Given any push, when it is sent, then `data` has `notificationId`, `category`, `jobId`, `businessId` and `userId`, and nothing else [B73 `data`; the offer routes need `businessId`]
- [x] Given an offer sent to two techs, when the pushes go out, then each carries the job's business and its own tech's id [VA Security: business A and B]

## The buttons (phone)

- [x] Given a signed-in person, when sign-up runs, then the category `job_offer` is set with "Accept" then "Can't", both opening the app and both asking to unlock [PS F2; phone]
- [x] Given setting the buttons fails, when sign-up runs, then the token is still saved and only the error's name is logged [B359 "never throws"]
- [x] Given a build without `expo-notifications`, when the app starts, then no buttons are set, no press is read and nothing throws [B359 old builds]
- [x] Given a normal tap, another category, an unknown action or `data` with a missing or wrong id, when it arrives, then nothing is sent, nothing opens and it is not cleared [B389 owns the tap]

## Accept

- [x] Given an open offer, when the tech presses Accept, then `acceptOffer` is called once with the push's job and business, and the job screen opens [PS F2]
- [x] Given the app was closed, when a press starts it, then the press is sent once the session is known, and once only when the listener also gets it [PS F2; phone]
- [x] Given someone else was first (409 `job_taken`), when the tech presses Accept, then "Job taken" shows and no job screen opens [VA F2]
- [x] Given the job was canceled or the offer declined (404), when the tech presses Accept, then "This offer is no longer open" shows [B15]
- [x] Given no network, when the tech presses Accept, then the no-connection words show, and nothing is sent later when the network is back [VA F15]
- [x] Given any other failure, when the tech presses Accept, then the offer shows with the error text and both buttons, and no retry goes out by itself [code: `acceptOutcome` `failed` in `tech-job/offer.ts`; `standards/global/errors.md` "error state with a retry action"; VA F15: never kept]

## Can't

- [x] Given an open offer, when the tech presses Can't, then `declineOffer` is called once, the offers list is read again and the person goes back, or to Today when there is no screen behind [PS F2; B15 Pass]
- [x] Given the offer was already answered, taken or canceled (409 `offer_answered` or 404), when the tech presses Can't, then it ends the same way with no error [B15]
- [x] Given no network, when the tech presses Can't, then the no-connection words show and nothing is sent later [B15]

## Pressed again

- [x] Given a press was taken for a notification, when the same or the other button arrives for it again, then nothing more is sent [VA F2 "exactly one wins"]
- [x] Given a press was taken, when it is handled, then that push is dismissed and the kept response cleared [phone: Android leaves it]
- [x] Given the owner sends the offer again (a new notification), when the tech presses a button on it, then it is sent [`sendOffers` contract: a new push]

## Who and when

- [x] Given a signed-out phone, when a button is pressed, then nothing is sent, and nothing is sent after a later log in [VA F2; only signed in may accept]
- [x] Given another person is signed in, when a button on the first person's push is pressed, then nothing is sent and the offer screen opens as the signed-in person [VA Security]
- [x] Given a press while the app is not in front, when it arrives, then nothing is sent until the app is in front [same auth as in the app]
- [x] Given a press older than 30 s when it could be sent, when the app is ready, then nothing is sent and the offer screen opens with its buttons [VA F15: never kept]
- [x] Given a press opened its offer in time but the screen shows more than 30 s after the press, when the screen takes it, then nothing is sent and the offer shows with its buttons [same]
- [x] Given that offer's screen is on top, when a press opens it, then it replaces the old copy; on top of any other screen it opens above it [an old copy could still show Accept]
- [x] Given the person opened another screen while Accept or Can't was on its way, when the answer comes, then that screen stays, and the offer moves on (job screen, or back) once they are back on it [never move a screen the person chose]
- [x] Given a link or route to `/offer/[jobId]` with any extra params, when it opens, then no answer is sent [PS F2: the tech answers]

## Permissions

- [x] Given a tech who was disabled or removed, when they press Accept, then the API answers 404 and "This offer is no longer open" shows [VA F2 "cannot accept"]
- [x] Given a tech who was disabled or removed, when they press Can't, then the API answers 404 [same]
- [x] Given a removed tech whose new token has no business, or none where they may accept (403 `no_business` or `permission_denied`), when they press Accept or Can't, then Accept shows "This offer is no longer open" and Can't ends with no error [same]
- [x] Given the database refuses an answer (42501), when the API turns it into a 404, then the log line has `causeCode` 42501 [`standards/global/errors.md`: no swallowed errors]
- [x] Given a press held for one person, when the session ends or another person signs in, then it is never sent [VA Security]
- [x] Given a 401, when a press is sent, then the person is signed out and the press is not sent again [VA Security]
- [x] Given a press, when it is handled or fails, then no id, push text or token is logged [B73]

## Out of scope

- **Android buttons while the app is not in front** (decision for Edan in #660, see `shape.md`): needs a
  data-only push and a background task, which may make an offer less sure to show. Until then an
  Android tech taps the push and answers in the app
- Showing pushes while the app is open, and opening the job from a normal tap: B389
- Answering without opening the app: a closed iPhone app would lose the press
- Real-phone test with live keys: B326 (Edan)
- Removing old offer pushes from the phone when the offer is gone or the person signs out
- New screens, new result words, changes to `design/`
