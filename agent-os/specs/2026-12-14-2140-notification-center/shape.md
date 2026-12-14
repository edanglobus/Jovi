# Shape: Notification center and settings screens (B74)

## Scope

F17 on the phone, on top of the B21 API (spec `2026-12-14-0900-notifications`): the notification
center (inbox), the category switches per business with job offers locked on, the "Don't miss a
job" explainer before the phone's permission ask, and a banner when notifications are off on the
phone with a link to the phone's settings.

Designs (approved 2026-12-13):

- `design/mobile/new-technician-life-and-notifications/notifications-inbox-default.png` (`150:7968`)
- `design/mobile/new-technician-life-and-notifications/notifications-settings-default.png` (`150:8016`)
- `design/mobile/onboarding-and-login/onboarding-and-login-notifications-permission-prompt.png` (`20:685`)
- States: `design/mobile/states-onboarding-and-login/onboarding-and-login-notifications-{empty,loading,error,offline,long-content}.png`

## Routes

No new or changed API route. The screens call the four B21 routes through `api.call`:
`listNotifications`, `readNotification`, `listNotificationSettings`, `setNotificationSetting`.

## App layout

- `features/notifications/` (new): `index.ts` door; plain `.ts` logic with vitest
  (`inbox.ts`, `settings.ts`, `permission.ts`); hooks (`use-notifications.ts`,
  `use-notification-settings.ts`, `use-phone-permission.ts`); screens `InboxScreen`,
  `SettingsScreen`, `PermissionExplainerScreen`; components `NotificationRow`, `SwitchRow`,
  `OffBanner`, `NotificationsLinks` (the two rows on Me)
- `app/notifications/` (new): `_layout.tsx` (a Stack), `index.tsx` (inbox), `settings.tsx`,
  `permission.tsx`. Route files render the feature's screen, nothing more
- One stack entry in `app/_layout.tsx`: `<Stack.Screen name="notifications" />` inside the
  signed-in guard
- `app/(tabs)/me.tsx`: passes `<NotificationsLinks />` as the Me tab's content (two rows:
  Notifications, Notification settings)
- Words in `src/i18n/en.ts` under a new `notifications` block

## Decisions (autopilot, small and reversible)

- **Which categories a person sees**, per business: tech categories when the person may accept
  jobs there (`job.accept`), owner categories when they see every job (`job.view_all`), both
  when both. The API still answers every category; the app only filters (B21 decision)
- **Locked switch**: a category with `locked: true` (job offers) shows on and disabled, with
  "Always on" under it. The app never sends a change for it
- **Switch change** is sent at once and shown at once; a failed save puts the switch back and
  says so. A 409 `category_locked` is treated the same (the API decides)
- **Many businesses** (ADR 0010): settings show one business at a time, with business chips when
  the person has more than one (the claim has no names yet, so chips read "Business 1", "Business
  2" by sorted id, like `new-job/business.ts`); the inbox is one list across businesses
- **Tap a notification**: marks it read (the API keeps the first time), then opens by category:
  `job_offer` opens `/offer/[jobId]` (the offer screen sends an accepted job on to its job
  screen); other tech categories open `/job/[jobId]`; owner categories open the Today tab (there
  is no owner job screen on the phone yet). No `jobId`: only marks read. The routes are the Expo
  Router paths in `src/app/`; `features/tech-job` is not imported or changed (its `jobRoute` is
  not in its door; open PR #137 owns that folder)
- **Row words** come from the category (`t("notifications.category.<c>")`) and the time:
  today shows the time, yesterday "Yesterday", older the date (`en-US`, phone's zone). Unread
  rows are bold with a dot; the count under the title counts unread rows on screen. Pages load
  on scroll through the API cursor
- **Phone permission behind a small port** (`permission.ts`): `status()` gives `granted`,
  `denied`, `undetermined` or `unavailable`; `ask()`. No new dependency now (open PR #142 owns
  `package.json` and the lockfile; `expo-notifications` is not installed), so the only adapter
  answers `unavailable`. B73 adds the real adapter with `expo-notifications`; screens and logic
  don't change
- **Banner**: `denied` shows "Notifications are off" with "Open settings"
  (`Linking.openSettings()` from React Native, no new dependency) on the inbox and the settings
  screen; `undetermined` shows "Turn on notifications", which opens the explainer;
  `granted` and `unavailable` show none
- **Explainer**: "Turn on notifications" calls `ask()` then goes back; "Not now" goes back. It
  is opened from the banner, never shown on its own yet (the first-run ask after sign-in comes
  with B73, when the ask is real)
- **States**: loading, empty ("No notifications yet"), error with Try again, offline, from the
  states designs; long text wraps

## Out of scope

- The real OS permission ask and reading the real status (`expo-notifications`, B73, blocked on
  Edan's Expo credentials); showing the explainer on its own after sign-in (B73 / onboarding)
- Job title, business name and amounts on rows (the B21 notification carries only category,
  business and job id): follow-up row "Notification rows show the job title and business name"
- The design's other categories (Office messages, Money & settle-ups, Tips and news) and Quiet
  hours (B75): product question below
- An owner job screen on the phone (owner taps open Today)
- Business names on the settings chips (the token claim has none; B80 adds names, e.g. `GET /v1/me`)
- A shared `Switch` or list row in `@jovi/ui`: built in the feature; moved down when a second
  feature needs it
- An unread count from the server, and badges on the tab bar or app icon

## Product questions (needs-edan)

1. The settings design lists Job offers, Office messages, Money & settle-ups, Tips and news and
   Quiet hours; product spec F17 lists reminder, change or cancel, week closed (tech) and job
   taken, not taken, closed, stuck, evening summary (owner). We build the F17 list with the
   design's look. Which list is right?
2. The settings note says offers "can't be fully muted while on shift"; F17 says always on. We
   keep always on (B21 locks it)
