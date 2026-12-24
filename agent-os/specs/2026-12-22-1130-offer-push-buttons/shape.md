# Shape: Accept and Can't buttons on the job offer push (B361)

## Scope

The job offer push gets two buttons, **Accept** and **Can't**. A press opens the app, which sends
the answer to the offer API (`acceptOffer`, `declineOffer`) and shows the result on the offer and
job screens that exist. The API stays the only judge: the phone never decides who won.

**Android has no buttons in any state today.** App in front: the push is not shown at all until
B389. App closed or behind: the push stays as today, a tap with no buttons (#660); why, and what
it would take, is under "Android". **iPhone** has the buttons in code and on fakes only: they are
not proven until a real phone runs them (B326).

**Correction (B389, 2026-12-24)**: with expo-notifications 58.1.12 a push in front does show, with the
buttons on Android, by the package's own default. See `2026-12-24-0430-push-opens-job`.

Source: backlog B361; product-spec F2 ("Push shows ... Accept / Can't", "Expo Push (APNs, FCM)
with notification actions", "First to accept wins; others see Job taken"); v0-acceptance F2, F15,
F17; specs `2026-12-22-1500-real-push` (B73), `2026-12-22-0900-phone-push-signup` (B359),
`2026-12-14-0020-offer-accept`, `2026-12-14-1520-tech-job-screens` (B15).

## What the phones can do (checked 2026-12-22, expo-notifications 58.1.12)

| Claim                                                                                                                                           | Where it was checked                                                                                                                                             |
| ----------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `setNotificationCategoryAsync(id, actions)` makes the buttons; the id may not hold `:` or `-`                                                   | package `src/setNotificationCategoryAsync.ts`                                                                                                                    |
| Expo push takes `categoryId` per message (listed for Android and iOS)                                                                           | Expo docs, "Sending notifications"                                                                                                                               |
| A press arrives as a response with our `actionIdentifier`; a normal tap has `DEFAULT_ACTION_IDENTIFIER`                                         | package `src/NotificationsEmitter.ts`                                                                                                                            |
| A press that does not open the app never reaches JS when the app is closed (killed)                                                             | package `src/Notifications.types.ts`, `opensAppToForeground`                                                                                                     |
| iOS keeps a press that started the app until JS reads `getLastNotificationResponse()`; the same press can reach the listener too                | package `ios/.../NotificationCenterManager.swift`, `EmitterModule.swift`                                                                                         |
| iOS asks to unlock first for an action that opens the app, and for one with `authenticationRequired`                                            | Apple docs, `UNNotificationActionOptions`                                                                                                                        |
| Android ignores `isAuthenticationRequired`, and does not take the push away after a button press                                                | package `ExpoNotificationCategoriesModule.kt`, `NotificationsService.kt`                                                                                         |
| Android: a push with a title is a "Notification Message"; not in front, the OS shows it, not the package, and only the package adds the buttons | Expo docs "What you need to know"; package `ExpoNotificationBuilder.kt`, `ExpoFirebaseMessagingService.kt`; Expo issues 31503 and 36282 (read through a summary) |

Not verified (needs a real phone and B326's keys): that Expo's service passes `categoryId` on to
Apple as documented, buttons with hidden lock screen previews, and what `AppState` reads behind an
Android lock screen.

## Android

B73 sends `title` and `body`, so Android shows the offer push itself, without buttons. Buttons
need a data-only push that a background task (`expo-task-manager`, new native module) turns into a
notification. That needs the platform saved per token (iOS shows nothing for a data-only push),
and Expo's docs say the OS does not guarantee delivery to the app: an offer could fail to show at
all. Trading offer delivery for buttons is Edan's call, so it is out of scope. The category is
registered on both platforms, and `categoryId` is harmless on Android: when the package itself
shows an offer (after B389, app in front) the buttons are there and follow the same rules.

## API change (push adapter)

Yes, the payload changes. `integrations/push/expo.ts`:

- `job_offer` messages get `categoryId: "job_offer"`. Other categories get none
- `data` of every push gets `businessId` (both offer routes need it) and `userId` (who it was sent
  to). Only ids, as today; no new text

`PushMessage` and messaging's `PushPort` get `businessId`; `pushAll` takes it from the saved
notification, `pushSaved` from the event. No contract route, table or migration changes. The accept
and decline routes change in one way: a tech disabled or removed since their token was made got 403
(the database refuses, 42501) and now gets the 404 the contract lists (`notMemberIsNotFound`). The
database error stays as the cause and its code is logged (`causeCode`), so a broken grant shows.
A token made after the removal never gets that far: the route gate answers 403 `no_business` (or
`permission_denied` when another business gives no `job.accept`). The gate is shared, so the phone
reads those codes as gone (`isGoneCode`).
`@jovi/shared` (`contract/messaging.ts`) gets the names both sides use: `offerPushCategory`
(`"job_offer"`) and `offerPushActions` (`accept`, `decline`); `auth/session.ts` gets
`onPersonLeaves`, moved out of B359's `followSignedInRun`.

## Phone

**Port** (`notifications/push-device.ts`, adapter and fake): `setButtons(category, buttons)`,
`onResponse(listener)` (the listener, plus the kept response at start), `clearResponse()`,
`dismiss(id)`. The build without the module does nothing.

- Both buttons: `opensAppToForeground: true` (else a closed app loses the press) and
  `isAuthenticationRequired: true`. Set where the channels are set (`push-sign-up.ts`)
- Labels "Accept" and "Can't" (F2's words) as two new keys in `i18n/en.ts`

**Reading a press** (`notifications/offer-press.ts`, plain TS): only a `job_offer` push with our
two action ids and valid ids in `data` counts. Anything else, a normal tap too, is left alone and
not cleared (B389).

**Before sending**, in this order:

1. One press per notification (`notificationId`) in an app run: the first wins, later or doubled
   ones do nothing. The push is dismissed and our response cleared
2. Wait until the session is known and the app is in front (`AppState` "active")
3. More than 30 s since the press: not sent, only the offer opens. An accept is never kept for
   later (F15)
4. Signed out: dropped for good, also after a later log in. The app shows its sign-in screens
5. Signed in as someone other than `userId`: not sent. The offer screen opens and the API answers
   for the person signed in

**Sending** (`tech-job`): the press waits in memory (`tech-job/offer-press.ts`), the app opens
`/offer/[jobId]`, and `useOffer` takes it and calls the same `accept` or `pass` as the buttons on
screen, without reading the offer first (fewer steps, and the API's own "Job taken" shows). The
answer is **never** a route param: a link like `jovi://offer/...` must not be able to accept a job.
`afterAccept` gets a null job type then, so the job screen loads its own data. A held press keeps
its 30 s limit, so a screen that shows late does not send it. It is also dropped when the session
ends or the person changes, so it never goes out as someone else.

When that offer is already on top, the new screen replaces it, so no old copy stays below. An
answer that lands while another screen is on top moves nothing until the person is back on the offer.

**Wiring**: one hook in the root layout, because a press can arrive signed out. It opens the offer
once `index` has sent the person to Today, else that redirect would replace the offer.

## What the person sees (existing screens and words only)

| API answer                                         | Accept                                                | Can't                                                    |
| -------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------- |
| ok                                                 | Job screen with address and phone                     | Back, as Pass does; Today when there is no screen behind |
| 409 `job_taken`                                    | "Job taken", "Someone else accepted this job first."  | -                                                        |
| 409 `offer_answered`                               | -                                                     | Same as ok                                               |
| 404, 403 (canceled, declined, not in the business) | "This offer is no longer open"                        | Same as ok                                               |
| No network                                         | No-connection words that exist; not kept, not retried | Same                                                     |
| 401                                                | Signed out as for any call                            | Same                                                     |
| Other                                              | The offer with the error text and both buttons        | Same                                                     |

While it is on its way the screen shows its loading state. Offers have no expiry in V0 (only the
owner is alerted), so an old offer that is still open can be accepted.

## Lock screen

The rule is "same as in the app": an unlocked phone, a live session, the API's checks. iOS unlocks
first (both options above). On every phone nothing is sent until the app is in front. No answer is
ever sent from the background.

## Security

`data` on the phone is not trusted: ids are checked, the API checks the caller, business and offer
again (`job.accept`). Nothing logs the ids, the text or the token; at most the error's name.

## Touches

`apps/api/src/integrations/push`, `apps/api/src/modules/messaging`, `apps/api/src/modules/dispatch`,
`apps/api/src/platform` (`errors.ts`, `http/errors.ts`: the cause's code in the log),
`packages/shared/src/auth`,
`packages/shared/src/contract/messaging.ts`, `packages/shared/src/index.ts`,
`apps/mobile/src/features/notifications`, `apps/mobile/src/features/tech-job`,
`apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/i18n/en.ts`, `apps/mobile/AGENTS.md`. No tables.
No overlap with #653, #654, #655 beyond the hot file `packages/shared/src/index.ts`.
