# Shape: A pressed push opens its job (B389)

## Scope

1. A normal tap on a push opens what the same row in the notification center opens
2. A push that arrives while the app is open is shown, by a rule of ours

Phone only. No API, contract or database change, no new screen or words. Source: backlog B389;
v0-acceptance F17 ("tapping it opens the job"), Security; specs `2026-12-22-1130-offer-push-buttons`
(B361), `2026-12-14-2140-notification-center` (B74), `2026-12-22-1500-real-push` (B73).
No vendor call outside the `PushDevice` port. Real phones wait for the push keys (B326).

## What the phones do (read 2026-12-24 in the installed expo-notifications 58.1.12)

| Fact                                                                                                         | Where                                                                      |
| ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| With no handler of ours, a push in front already shows: banner, list, sound, badge                           | `src/NotificationsHandler.ts`, `CHANGELOG.md` 58.0.0 (#49072), SDK 58 docs |
| `setNotificationHandler` replaces that rule. No answer within 3 s: the push shows                            | same; `SingleNotificationHandlerTask` (Swift, Java)                        |
| The handler is asked only with the app in front                                                              | `ExpoHandlingDelegate.kt`; iOS `willPresent`                               |
| A normal tap is a response with `DEFAULT_ACTION_IDENTIFIER`, also when the tap starts the app                | `NotificationsEmitter.ts`, `NotificationSerializer.java`                   |
| The last response is kept in memory until `clearLastNotificationResponse()`; the listener may get it as well | `EmitterModule.swift`, `NotificationsEmitter.kt`                           |
| `data` of a tap that starts an Android app is our own object again                                           | `toResponseBundleFromExtras` (`dataString`), `mapNotificationResponse.ts`  |

So B361's "not shown at all until B389" is wrong for this version (a note is added there). Part 2
is still needed: the package's rule also shows another person's push, and it may change with an update.

Not verified until B326: a tap from an iPhone lock screen, an Android tap with the app killed, how
the banner looks in front.

## The port (`push-device.ts`, adapter, fake)

- `PushResponse.action` is `PUSH_TAP` (`"tap"`) for a normal tap: the adapter turns
  `DEFAULT_ACTION_IDENTIFIER` into it. No button has that id. The offer reader ignores it, as today
- `showInFront(decide: (data: unknown) => boolean): void`: asked for each push that arrives with
  the app in front. true: banner, list and sound; false: nothing. No badge: the app keeps no count.
  The adapter calls `setNotificationHandler`. `unavailablePushDevice`: does nothing
- Fake: `arrive(data)` answers whether it would show (true with no rule set, as the package)

## What a tap opens

`inbox.ts`: the part of `tapAction` that picks the screen becomes `openTarget(n, actions)`, which
needs only `category`, `jobId` and `businessId`. `tapAction` and the push tap both call it, so
there is one rule for owner and tech, and a new category is added once. What each category opens
does not change. `actions` come from the signed-in person's token, never from the push.

`push-tap.ts` (plain TS, beside `offer-press.ts`) reads `data` as untrusted: `notificationId`,
`businessId` and `userId` must be uuids, `category` a text, `jobId` a uuid or null. A category this
build does not know is `"unknown"`, as in the inbox (B511): Today. Anything else wrong: nothing opens.
The two readers share one check of the data (`push-data.ts`), not a copy.

No job (`evening_summary`, `new_device_login`, `export_ready`): the notification center
opens, where its row is.

## When it opens (`createPushTaps`)

1. Every tap: the kept response is cleared at once, so it is never read again. The phone takes a
   tapped push away by itself: no `dismiss`
2. One tap per `notificationId` in an app run (the listener and the kept response may both bring it)
3. It waits in memory until the session is known and the app is in front (so after an unlock)
4. Nobody signed in, or someone other than `userId`: dropped for good, also after a later log in.
   Nothing opens; the app shows what it showed
5. Two taps waiting: only the newest opens
6. No time limit: opening a screen changes nothing. The 30 s of B361 is for answers

The hook `usePushTaps(signedIn)` (root layout, next to `useOfferPresses`) tells the reader what
shows (`shows()`); the tap also waits there until `index` has sent the person to Today
(`usePathname()` is not `/`, learning of #658); no longer signed in by then: dropped. `openPushTarget(target, shown, router)`: already on top with the same business:
`replace`, so no second copy; Today or the center already on top: nothing; else `push`, as the
inbox does, so a half-typed close stays below.

Only a tap that opens a job target also marks the notice read (`readNotification`, repeat-safe), as
the inbox does. It never holds up the opening; a failure logs the error's name only. With no job the
row in the center stays unread, for the person to tap.

## The job is no longer theirs

The phone does not check first: the screen asks the API and shows the states that exist. Offer:
"This offer is no longer open". Job: the canceled view (B244) or the gone message. Owner job: its
failed card.

## Shown while open

`mayShowInFront(data, session)`: hidden when nobody is signed in, or when `data.userId` is a uuid of
someone else than the person signed in. Else shown, also while the session loads and for a payload
this build can't read: a missed offer is worse than a plain banner. Read again for each push.
On Android an offer shown in front has Accept and Can't (category from B361); its rules cover them.

## Autopilot defaults (small, reversible)

- No job: the notification center opens, since "nothing" looks like a broken tap from outside the app
- Another person's push: the tap opens nothing, and it is hidden in front (names, addresses)
- A tap while signed out is not kept for after the log in
- A push in front changes no screen by itself: no refresh of Today, no jump

## Accepted risks

- "Signed out" is also what an app opened with no network looks like (B512). A push then is not shown in
  front and a tap is lost; the row is in the center
- A tap within 30 s of the last read of that job shows the held answer, as from the inbox
- `push("/today")` from a deeper screen puts a second Today on top, as the inbox does today

## Left for a new backlog item

Owner notices about a job (taken, not taken, handed back, closed, stuck, added, fix requested) open Today, by
B74's rule from when the phone had no owner job screen. F17 says "opens the job". Now Owner job
(open) and Past job (done) exist, but the push carries no status to choose by, and Owner job has no
Assign button while Today has. Changing it in `openTarget` changes the inbox and the push together.

## Touches

`apps/mobile/src/features/notifications`, `apps/mobile/src/app/_layout.tsx`,
`apps/mobile/AGENTS.md`, `packages/shared/src/contract/api-failure.ts` (its name, for the log), `agent-os/specs/2026-12-22-1130-offer-push-buttons` (a correction). No tables.
Not `tech-job`, `board` or `today` (PR 876), not `packages/ui` (PR 873). PRs 873 and 878 also add lines to `_layout.tsx`.
