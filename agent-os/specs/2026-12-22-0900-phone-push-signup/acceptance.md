# Acceptance: Phone push sign-up (B359)

Source: backlog B359, product-spec F17, spec `2026-12-22-1500-real-push` (Out of scope "Phone
side"), spec `2026-12-14-2140-notification-center` (explainer, permission port). Each line
becomes one test with the same words (vitest, fake `PushDevice`, fake `register` and `remove`).

## Android channels

- [ ] Given the app starts on Android, when sign-up runs, then every entry of `pushChannels` is set on the phone with the same id, name and importance, before any token is asked
- [ ] Given `pushChannels`, when the channels are set, then `job_offers` is `max`, `jobs` is `high` and `updates` is `default` (the ids the API sends in `channelId`)

## Save the token

- [ ] Given a signed-in person and the phone allows notifications, when the tabs open (app start or right after log in), then the phone's Expo token is saved once with `registerPushToken`
- [ ] Given the token was saved in this run, when sign-up runs again (app back to the front), then no second save is sent for the same token
- [ ] Given the phone never asked or said no, when sign-up runs, then the phone is not asked, no token is read and nothing is saved
- [ ] Given the explainer, when the person taps "Turn on notifications" and the phone says yes, then the token is saved at once
- [ ] Given notifications were turned on in the phone's settings, when the app comes back to the front, then the token is saved
- [ ] Given a simulator or emulator (not a real phone), when sign-up runs, then no token is read and nothing is saved
- [ ] Given an app built before `expo-notifications` (no native module), when the permission or sign-up runs, then the permission is "can't tell" and nothing is asked, read or saved
- [ ] Given the phone can't give a token, or the save fails or finds no network, when sign-up runs, then nothing throws and the next start tries again
- [ ] Given a token, when sign-up saves it or fails, then the token is never logged and never written to device storage
- [ ] Given a save on its way, when sign-up runs again before it ends (tabs open and app to the front), then one save is sent and both wait for it
- [ ] Given the phone's ask fails, when the person taps "Turn on notifications", then the explainer still closes, nothing is saved and only the error's name is logged
- [ ] Given the phone says yes and the save is slow, when the person taps "Turn on notifications", then the explainer closes without waiting for the save
- [ ] Given a permission read, token read or save that never ends, when sign-up runs again after 10 s, then it tries again and the token is saved
- [ ] Given a sign-up that already read "not granted", when the explainer's yes starts another before it ends, then the token is still saved
- [ ] Given the phone fails to read the permission, when a screen shows, then it is "can't tell" and only the error's name is logged

## Remove the token on sign out

- [ ] Given a saved token, when the person signs out, then `removePushToken` is called with it before the session ends, and the sign out finishes
- [ ] Given no save worked in this app run (restarted and the save fails, its answer was lost, permission now off, sign-up never ran), when the person signs out, then the phone's token is still read, without asking the phone, and removed
- [ ] Given a phone with no token to give (simulator, old build, a read that fails), when the person signs out, then no remove is sent and the sign out does not wait
- [ ] Given the remove fails, finds no network or takes more than 3 s, when the person signs out, then they are still signed out and the wipes still run
- [ ] Given a before-sign-out step and a wipe step, when the person signs out, then the before step runs while the session is still signed in and the wipe after it
- [ ] Given a person signed out, when another person logs in on the same phone, then the same token is saved again for them
- [ ] Given a before-sign-out step that fails, when the person signs out, then they are still signed out, the wipes still run and only the error's name is logged
- [ ] Given a save on its way, when the person signs out, then the save is awaited and its token removed before the session ends
- [ ] Given a save and a remove that together take more than 3 s, when the person signs out, then the sign out waits 3 s in all, the remove is sent within them and none after that
- [ ] Given a token read that takes more than 3 s, when the person signs out, then the sign out waits 3 s in all and no remove is sent after that
- [ ] Given sign out started, when sign-up runs or was still reading the token, then no new save is sent and the token being read is awaited and removed

## The signed-in run ends

- [ ] Given a saved token, when a 401 signs person A out (no before step) and person B logs in, then the token is saved again for B
- [ ] Given a saved token, when the session turns into another person's or ends by itself, then the token is saved again; a refreshed session of the same person sends nothing
- [ ] Given a save still on its way when the run ends, when person B logs in, then B gets their own save and the late one counts for no one
- [ ] Given the sign out itself failed and the person stays signed in, when sign-up runs again, then the token is saved again

## iOS time-sensitive and app config

- [ ] Given `app.json`, when it is read, then the `expo-notifications` plugin is listed and `ios.entitlements` has `com.apple.developer.usernotifications.time-sensitive` set to true
- [ ] Given the mobile `package.json`, when it is read, then `expo-notifications` and `expo-device` are SDK 58 versions (`~58`)

## Permissions

- [ ] Given signed out, when the app starts, then no token is read and nothing is saved (the tabs, which run sign-up, exist only signed in)
- [ ] Given an owner, a tech, or a person in business A and B, when sign-up runs, then it is the same single save with no business id (the token is the person's, B73)
- [ ] Given sign-up, when it runs, then it only reads the permission: only the explainer's "Turn on notifications" asks the phone (F17: explain first)

## Out of scope

- Opening the job when a push is tapped (v0-acceptance F17 "tapping it opens the job" is done
  in the in-app center; push tap: new row)
- Showing a push while the app is open (`setNotificationHandler`): new row
- Saving again when Expo changes the token mid-run (`addPushTokenListener`): the next start covers it
- Accept / Can't buttons on the offer push: B361
- Expo receipts: B360
- Apple push key, Firebase `google-services.json`, real-phone test: B326 (Edan)
- Any new screen or words: the B74 explainer and banner are reused as designed
- Product questions (needs-edan #634, already open): channel names and grouping, 10 phones per
  person. The phone reads `pushChannels`, so an answer changes `@jovi/shared` only
