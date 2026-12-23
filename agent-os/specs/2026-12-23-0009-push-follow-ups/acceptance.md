# Acceptance: Push follow-ups at sign out (B388)

Source: backlog B388, product-spec F17 and 8.6, spec `2026-12-22-0900-phone-push-signup`. Each
line becomes one test with the same words (vitest, fake `PushDevice`), in
`notifications/push-sign-up.test.ts` (the adapter's order: `step-cap.test.ts`). All B359 lines stay true and their tests unchanged.

## Read the token again

- [x] Given the token is not known and the first read at sign out fails, when the person signs out, then it is read once more at once and the token is removed
- [x] Given a sign-up still reading the token, when the person signs out and that read fails, then it is read once more and the token is removed
- [x] Given both reads at sign out fail, when the person signs out, then there is no third read, no remove is sent, and the sign out does not wait
- [x] Given the first read at sign out fails only after the 3 s are over, when the sign out has gone on, then the token is not read again and no remove is sent

## Stop delivery on the phone

- [x] Given a saved token, when the person signs out, then the token is removed and delivery is stopped on the phone before the session ends
- [x] Given both reads fail, the remove fails or finds no network, or the permission is off, when the person signs out, then delivery is still stopped on the phone
- [x] Given a token read on its way, when the person signs out, then delivery is stopped only after that read ended
- [x] Given a save or a remove that is stuck, when the person signs out, then delivery is stopped without waiting for it
- [x] Given stopping delivery fails or never ends, when the person signs out, then the remove is still sent, they are signed out within 3 s, and only the error's name is logged
- [x] Given a token read that ends after the 3 s, when nobody signed in since, then delivery is stopped then
- [x] Given a token read that ends after the 3 s, when the next person's sign-up already started, then delivery is not stopped
- [x] Given a saved token and a token read on its way (app back to the front), when the person signs out, then the token is removed at once and delivery is stopped only after that read ended
- [x] Given a token read that outlives its 10 s cap, when it ends after the stop and no signed-in person needs delivery, then delivery is stopped again; when the next person's sign-up already started, it is not
- [x] Given turning auto-registration off fails or never ends, when delivery is stopped, then the phone is still unregistered within 1 s and the error is passed on
- [x] Given auto-registration on its way off, when delivery is stopped, then the phone is unregistered only after it
- [x] Given a stop still on its way, when the next person logs in, then their token is read only after the stop ended, or after 10 s, and saved
- [x] Given a simulator or an app built before `expo-notifications`, when the person signs out, then nothing is stopped and the sign out does not wait

## Channels never block the sign-up

- [x] Given a `setChannel` that never ends, when 10 s have passed, then the buttons are set, the token can be saved and only the error's name is logged
- [x] Given a `setButtons` that never ends, when 10 s have passed, then the token can be saved and only the error's name is logged
- [x] Given channels that are stuck, when the person signs out or the session ends before the 10 s cap, then no token is read and nothing is saved after it

## Permissions

- [x] Given an owner or a tech, in business A or B, when they sign out, then the same steps run with no role and no business id (the token is the person's, B73)
- [x] Given a sign out, when delivery is stopped, then the phone is never asked for the permission

## Out of scope

- A 401 or a session that ends by itself: no before step runs, so nothing is stopped (B359 risk;
  a stop there needs no session, so it can be its own row)
- Stopping a save already sent (B359 accepted risk: the API client has no abort signal)
- Clearing pushes already shown on the phone
- Unit tests of the expo adapter, and a real-phone test: B326 (Edan)
