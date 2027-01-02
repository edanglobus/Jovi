# Owner web (apps/web)

React + Vite single page app for owners (ADR 0016). Techs use the phone app. Never import from
`apps/mobile` or `@jovi/ui` (React Native); share through `@jovi/shared`. UI from the web door
`@jovi/ui/web` (ADR 0022, B341): `main.tsx` imports its `styles.css` (Tailwind v4, the
`@tailwindcss/vite` plugin in `vite.config.ts`); vendor UI packages are fenced out by lint.

## Layout

- `src/routes/`: thin TanStack Router routes, wired in `src/router.ts`. A route renders a page
  from a feature, nothing more
- **Add a route** (B484, each section loads on its own):
  1. The page goes in the feature's door
  2. `src/routes/pages/<route>.ts`, one line: `export { MoneyPage } from "../../features/money";`
  3. `src/routes/<route>.tsx`: `component: lazyPage(() => import("./pages/money"), "MoneyPage")`. Only a
     search check or a path comes from the door here. Never `import()` a door: it brings all of it.
     Not lazy: the shell, not found, log in, create account
  4. Wire it in `src/router.ts`, add its line to the sections in `router.test.ts` (`pageOf` loads a page)
- `src/lazy-page.tsx`: `lazyPage`, and `PageError`, the router's error view: a page file that is gone (an
  old tab after a deploy) reloads the page once in 10 minutes, never offline or with a form open in a
  dialog; else Try again. Any other error keeps TanStack's view
- `sideEffects` in `package.json` (here, `packages/ui`, `packages/shared`, `packages/tokens`) lets the build take one
  export from a door. A file that does work on import (a CSS import, a global) must be listed there,
  or the build drops it with no warning
- First load budget: `node scripts/web-bundle.mjs apps/web/dist` after a build (from the root; CI runs it). A route's search
  (`validateSearch`) is in the first load with every import of its file: keep it in the feature's `url.ts` (B672)
- The contract's `summary`, `when` and `.describe` words are cut from the build (`scripts/contract-without-docs.ts`): never read them in the web
- Words load with the code that names them (B518, `scripts/words-where-used.ts`, build only: dev and Vitest have
  them all). Name a key whole (`"jobs.open"`) or by its start (`` `jobs.status.${status}` ``). The build fails on a
  word no file names, on a key that starts with `${` (`` `${section}.title` ``), and over `MAX_FIRST_LOAD_WORDS` in the first load.
  Limit: a key must come from code in `src/` that ran (then its word is there, whoever shows it), never from storage, the API or a package
  (`owner-insights.ts` and `returning-customers.ts` of `packages/shared/src/insights` are read too: name a new file of
  words in the script, or the build stops)
- `src/features/<f>/`: pages, components, hooks, API calls of one feature. `index.ts` is the door
- `src/config.ts`: reads `/config.json` at startup (never `import.meta.env` for settings). Hosted: the API's
  service serves the build and answers `/config.json` from its env (B107, ADR 0021); the
  committed `public/config.json` is for local `vite preview` only
- `src/api.ts`: `getApi()`, the typed API client (`createApiClient` from `@jovi/shared`). It sends
  the tab's token; a 401 for that token ends this tab's session only (never `endWebSession`, B394); an answer that lands after the session ended is dropped as
  `session_ended`; a step of a write outside `getApi()` (a file PUT) checks `getWebAuth().sessionRun` itself (B390). `src/web-api.ts`: `createWebApi`, with no auth import (the auth feature uses it for public routes)
- `src/query-client.ts` (B566): `createQueryClient()`, the page's one client. A refused read (`isGoneCode` of
  `@jovi/shared`: `not_found`, `permission_denied`, `no_business`) loses its data, keeps its error and is asked once; any other failure
  keeps the data and is tried 3 more times. Never list these codes in a feature. The client can't reach a copy in
  React state or `placeholderData`: hide it with `useWasRefused` / `useUnlessRefused` (`features/ui`), not by the error, which a
  new try clears. A list that waits for `useBusinessDay` adds `withDay`. `heldState` is the state of a page that holds rows.
  A refused write reads again what is on screen. A close that worked while its job was refused is said on the page (`jobs/hooks/use-hidden-close.ts`, B700). Test on this client with `test/after-refusal.fake.tsx`. Insights is stricter (`hooks/use-read.ts`):
  a refusal drops every answer of its business, also a first one still on its way, which is asked again when it lands (B605). An export's refusal
  (count, file, queue, poll or Export payroll) drops them too: wrap each such call in `orDrop` (B691). The queued export (`EXPORT_READ`) stays
- `src/session-end.tsx` (B390): when the session run ends (`getWebAuth().sessionRun`, `session-run.ts`:
  a person becomes no one or someone else, never a token refresh) it clears the `QueryClient`, makes
  a new one, clears New job drafts and mounts the page again. `getWebAuth().logOutCard` puts the small
  `LogOutCard` in place of the app when the session died after Log out was pressed (B442)
- `src/features/auth/`: log in by email or username and password and forgot password by emailed
  code (B134, `password-steps.ts`; the API session is kept by `adoptSession`), the session (tab `sessionStorage` only, or with
  "Stay logged in for 30 days" an HttpOnly cookie through `/auth/web-session/*`, `web-session.ts`,
  B118; the Vite dev server forwards that path to the API). `session-owner.ts` (B396) alone says who is
  signed in and writes the tab's session (`tab-session.ts`): each log in and end is a new run, and an
  answer from another run is dropped. Never call `supabase.auth.signOut()` or write the session elsewhere.
  `logOut()` ends the person of the press; a failure keeps them only if the browser may still remember
  them (`jovi.web-session-left`: "1", or "2" once Log out was pressed, B442). Tabs talk only on `jovi.log-out` (`{ userId, pressedAt }`). The device id sent with each log in
  (`device-id.ts`, B276: `jovi.device-id` in `localStorage`, where the only other values are the look and the background) and
  `AuthGate`, the root guard (signed out: `/log-in` or `/create-account`; a readable token with
  no business: setup at any path, B275; no `job.view_all`: "use the phone app"). Create account
  (B275, `sign-up-steps.ts` on the shared `askSignUpCode`/`finishSignUp`): email code, session
  kept tab only. `refresher.refreshSession()` asks a new token now (cookie when remembered).
  The setup page reaches the gate as `AuthGate`'s `setUp` prop from the root route (auth never
  imports setup), a file loaded on its own; `holdSetUpPage` keeps it up until the phone is saved or the page closes (never release on a failed try). The bare pages link with
  a plain `<a>`: importing `features/ui` from auth makes a cycle (`ui` -> `api.ts` -> auth).
  Its `supabase-auth-client.ts` is the only supabase-js importer, so the `LiveJobs` port lives here for now
  Look (B449, `design/v4/login`): every page is `components/AuthPage.tsx`; a new name or icon is
  `PRODUCT_NAME` and `public/app-mark.svg`. `linePlace` says under which field a line shows. The failed
  log out (`LogOutCard`) is the bare `FormPage`, no mascot (B565)
  Beside the form: one picture of the mascot with the app, `MascotWithApp` in a `ScenePanel` (B545)
- `src/features/ui/`: the shared parts. `ErrorState`, `LoadingState`, `Banner`, `ShareChoices`, `PercentStepper` are v4,
  looks in `ui.css` (B565): flat rules, only v4 variables (`v4-look.test.ts`). `RouterLink` is `exact`: without it the router marks
  a link as the current page on every page under it too
- `src/features/new-look/` (B893, ADR 0028): `useIsNewLook()`, which look a page shows. Under every other feature, also auth. It goes with the old pages (B920)
- `src/features/appearance/` (B672, B673): the look (Light, Dark, Same as device) and the background (Clean, the street, six scenes, Sky, Sand, Sage) this
  browser keeps under `jovi.look` and `jovi.background`. `useLookOnPage` in the root route writes `data-look` and `data-background` on `<html>`;
  `public/look.js` does it before the first paint and repeats the keys, the words and the light pages (tests hold them equal; served `no-cache`). A page that must stay light goes in `auth-gate.ts` and in `look.js`. `styles/dark.css` gives the v3 names their dark values: a
  `data-look="light"` box in a dark page uses v4 names only. `PageBackground` in the shell's `<main>` stands behind every page and stays while it scrolls;
  Today tells it the day (`useDayOnPage`). Its drawing loads after the first paint. Cards are `bg-bg-card`; words with no card get a plate: `pictured:` in
  `@jovi/ui`, the class `on-page` in the app
- `src/features/brand/`: `AppLogo`, `Mascot` (`pose`, `size`), `MascotWithApp` (log in) and `MascotPeek` (wraps the one card that needs a
  look). Only this folder names his pictures; one per page, never beside amounts, errors or a delete.
  `MascotStreet` (B673) and `Scene` (B781, drawn by `drawScene`) stand at the bottom of the window (`PagePicture`), with him on Today only
  New pose: `scripts/brand-mascot.mjs`, then `pictures` in `Mascot.tsx`
- `src/features/setup/` (B322, design/v4/onboarding/web-setup-\*): bare pages, each a `SetupPage` (`StepPage` with a
  live picture from 900 px). Step count: `SETUP_STEP_COUNT`. Only `setup-steps.ts` (paths, search) is in the
  first load: never import a trade pack, `JobTypeIcon` or a page from a file that is
  - Steps 1 and 2 with no business: `SetUpPage`, the gate's page at any path. `hooks/use-new-business.ts` holds
    both, so Back loses nothing; `/setup/business?trade=&businessId=` keeps the trade and the id (UUIDv7) over a reload (`/setup?businessId=` after Back),
    so a retry never makes a second business. Order: `createBusiness`, session refresh, phone, logo (20 s at most, never
    blocks). Once the business is there: no Back, step 2 at any address. Steps in `business-steps.ts`
  - Step 2 with a business: `SetupBusinessPage`, sends only what changed
  - Step 3, `/setup/job-types`: ticks and prices. `saveJobTypes` sends prices, added rows, then archives, through
    `features/ui`'s `saveJobType`
  - Step 4, `/setup/techs` (B472): techs or alone, and the default tech share. Continue sends `setBusinessSplit` (also
    unchanged; never when alone), then `worksAlone` when it is not what is saved (B537: a failure keeps the page),
    then `confirmGetStartedSetup` (B488: 5 s at most, a failure never blocks).
    The share's field and example are `features/ui`'s (`ShareField`, `ShareStep`, `exampleShares`), its rules (`shareOf`, `stepShare`) `@jovi/shared`'s
  - Step 5, `/setup/invite` (B290): the shared invite form of `features/ui` (`useInvite`, `InviteBody`, B479) by a
    picture of the message, which never holds the real link. After a send only Continue. A create's 403 or 404
    keeps the form here (no `onLost`). Setup never imports team or settings
  - Step 6, `/setup/import` (B857): the way to `/jobs/import?from=setup`, or Skip for now; passed over without `import.run`
  - `/setup/ready` (B472): what was set up, all read from the API; `worksAlone` hides the tech share and invites (B537). No
    Edit when Settings shows another business. No Trade row when the API has none. New job opens over it
  - `kept.ts`: what was typed before Back and step 2's notes wait in the `QueryClient` (B390)
  - Steps act on `?businessId=` (B291): `setupBusiness` picks it if the token holds it with every action the step
    needs (else home, never another business); no id: the only such business. `watchSession()` after every wait
- `src/features/join/` (B478): `/join#t=<token>`, the page an invite link opens in a browser, bare and
  shown to anyone (`gateFor`). The token stays in the hash and the preview's body; the API's page answer
  adds `no-referrer` and `noindex` there. Store buttons: `APP_STORE_URL`, `PLAY_STORE_URL` in the API's env.
  The last day is in the invite's `timeZone`, or the browser's when it is null (B695)
- `src/features/notifications/` (B303): `NotificationsBell`, the bell in the shell's toolbar
  (top end of the content), opens the panel (`role="dialog"`, Escape or a click outside closes):
  the first page of `listNotifications`; an `export_ready` row reads its export by the row's own
  businessId and Download asks `getExport` again for a fresh link, opens it through a hidden link
  (`downloadLink` of `features/ui`, never shown or kept) and marks the row read. `NOTIFICATIONS_KEY` is the door's
  query key (insights reads the list again when a queued export ends). Words in `notifications.ts`.
  A row of any kind with a `jobId` and a `jobTitle` is a link to `jobHref` when the person sees every
  job in its business (`rowHref`, B694), with `&business=` when Jobs shows another
  one (B708); no title means the job is gone or not theirs to see, so the row is plain
- `src/features/shell/`: `AppShell` (v4 B344: `@jovi/ui/web` `Sidebar` with logo, business card (`viewAllBusiness`'s name from `listMyBusinesses`, "Owner"), items, Settings and the user footer (`myLoginQuery`: the name, else the username, over the email, B483; 404 or a failure hides it) at the bottom, by it the "Account menu" with Log out (B393: `useLogOut` from auth's door, passed as `account`; a failed try shows a sticky banner); under 900 px it starts collapsed and closes on a pick (B402, `hooks/use-sidebar-collapsed.ts`: each side of 900 px keeps its own last press); under 600 px (`usePhoneWindow`, B415) no sidebar, the toolbar's `PhoneMenu` opens it over the page in a `NavSheet`; toolbar with New job and the bell, drawn by the page's `PageHeader` on its title line through `PageToolbar` (no header, or a phone: a line of its own); tab title by section, `hooks/use-tab-title.ts`; content), `NAV_SECTIONS` (one line per section, `place` list or bottom),
  `ComingSoonPage`, `NotFoundPage`. Section routes hang on the `shell` layout route
- `src/features/settings/`: `/settings` (B295, rows since B474): every setup answer, and the tax rate (B487), as a row in four
  cards, edited in place one at a time (`hooks/use-open-row.ts`: another Edit never drops typed text;
  focus goes in and back; `/settings?edit=share` opens one at once, B472). A row's form is mounted only while open: `useRowForm` (checks, one save at a
  time, problems) inside `RowForm`. Save sends only that row's field, then asks every read on screen again.
  Words in `business-details.ts`, the rules in `@jovi/shared` (`business-settings-rules.ts`, the phone's too, B583); the logo row acts at once (`use-business-logo.ts`; the send, `LogoTile` and `ReceiptPreview` are `features/ui`'s, shared with setup). Tech
  share and Team need `team.manage` in the same business (`use-team-rows.ts`, `tech-share.ts`): always say who
  keeps their own share; its example money is `exampleSplit` from `@jovi/shared`. No `business.manage`: no
  Business tab, `/settings` shows My account. The receipt preview is not drawn under 900 px. Looks in
  `business-settings.css`, by the lists' own width; use only a color variable `@jovi/ui/web` already uses
  (Tailwind leaves the others out of the build). The tabs are one list,
  `settings-tabs.ts` (a new tab is one line there and a route). `/settings/job-types` (B475): `DataTable`
  and a modal `Drawer`, the one place to change job types after setup. Rows are keyed by the type's `key`: an
  edit can answer a new id, the `key` stays. `saveJobType` (`job-type-save.ts` of `@jovi/shared`, also setup and the phone; it answers codes) sends name and prices, then the
  share on the answered id; a 404 reads the list again and looks for the `key`. A share that wasn't read is
  never "Business default" and never sent. Its questions are `JobTypeQuestions` (B751): `fields` goes as the whole list, only when changed. After a lost answer or a 5xx what was sent is `unsure`: Save sends it again even when it looks unchanged. One Idempotency-Key per opened add panel. `/settings/account` (B324): login
  rows, "Your data" with Download my data and Delete my account. The steps are `createMyDataSteps`
  and `createDeleteAccountSteps` in `@jovi/shared`; `account.ts` holds the words.
  `/settings/help` (B328): questions (`helpQuestions`), Email us only with `EXPO_PUBLIC_SUPPORT_EMAIL`, Send
  feedback (`createFeedbackSteps`, one key per message) and the version (`src/build-info.ts`: `package.json` and
  the commit from the build arg). Rules in `@jovi/shared`
- `src/features/legal/` (B325): `/terms` and `/privacy`, open to anyone. The words are in `content/`, loaded only with
  the page. In `@jovi/shared` `legal.ts`: `LEGAL_PAGES` (`areLive` hides every link, `updated` is the date shown:
  change it with the words) and `LEGAL_DETAILS` (company, address, state; null stays off the page). A new vendor or
  kind of data changes the Privacy Policy in the same PR; a test fails on a new adapter it does not name
- `src/features/dashboard/`: `/`, the owner's Today (B100, v4 B346, Figma 334:3648): greeting by the
  business's clock with the first name (`myLoginQuery`, the shell's own read; Today never waits for it, B483), `StatStrip`, Needs you by Your techs, Today's schedule. All from `/v1/board`
  plus `/v1/calendar` (`days` 1, the board's day) for the schedule, asked again on each job
  change through Supabase Realtime (B122, `live.ts`, `use-live-board.ts`), else every 4 s (60 s
  while live) while the tab is visible. `dashboard.ts` decides states, `today.ts` says every row in
  words; the API orders the rows, never sort them here. Buttons of Needs you: Assign opens the
  calendar's `AssignJob` on Today (`hooks/use-assigning.ts`), Review and Settle up are links
  (`moneyQuestionsHref`, `moneySettleHref`), Money ones only when Money shows the
  same business. The unpaid invoices row (B590, the board's `unpaid`) is always last and not in "3 more"; its
  Review opens `UNPAID_JOBS_HREF`. A failed schedule is said in its card only; a held one that can't reload shows
  the page's "Couldn't refresh" banner.
  A day with no jobs keeps the whole page (B559): `EmptyRow`s, and `HourLines` in the schedule. An empty board in the
  drawer's business (first with `job.create`) asks `searchJobs` (`businessId`, `limit` 1) on the same poll (B286): with
  no job at all the schedule's row is "Your first job goes here" with New job (`useOpenNewJob`).
  A row opens its job beside Today, and Close job starts in Close the job (B623, `hooks/use-today-job.ts`, the
  calendar's `useCalendarJob` and `JobSide`); a change of the open job reads Today again. One panel at a time.
  Get started card (B330, `get-started.ts`, `hooks/use-get-started.ts`): its own read beside the board
  (`["dashboard", "get-started", id]`, every 60 s, `steps=needed`: 3 steps for an owner who works alone, B537), above the day; while it loads or fails nothing
  shows. Job types opens `/settings/job-types` only when Settings shows this business. It stops asking once `show` is false or on a 403 or 404, until the page opens again
  - In the new look (B904, `useIsNewLook`): `DayBoard` in place of `TodayBody`. `day-look.ts` says it all in words from `ownerDay` and
    `dayCardWords` of `@jovi/shared`, the same as the phone. A tech picked in a row or a row dropped on a name is `useGiveJob` of jobs: the
    calendar's calls and overlap question, and the row moves only after the API's yes. What a drag does, the row or the job's own panel does too, for keys and touch.
    The own job's next step is `useOwnStep` of jobs, with no location
- `src/features/calendar/`: `/calendar` (B104, B146, v4 B504, `design/v4/calendar-customers`): Day, Needs a tech
  and a column per tech, or Week, a row per tech, Monday first. View and day are page state, not the URL.
  - Reads, each under `["jobs", "calendar", …]`, so every job action reads them again: `/v1/calendar` with
    `includeCanceled` every 15 s while the tab is visible; `/v1/board`'s techs (free now, busy until) only for
    today's Day; the open job's row from the Jobs table, as often (`hooks/use-calendar-job.ts`; the panel stays while another day loads)
  - `calendar.ts`: days, columns, hours, titles, states. `blocks.ts`: what a block, card, head and the line under the
    title say. `@jovi/ui/web` draws them (`CalendarDay`, `CalendarWeek`). Time code (`placeBlock`, `lanes`,
    `nowLine`, `shiftDay`) is `@jovi/shared`'s, shared with the phone. A short block is as tall as its words, so lanes
    are worked out from `calendarBlockMinutes`, not from the job's length
  - New look (B932): `hooks/use-shown-days.ts` reads the seven days once for both views and cuts the day from them (`dayOf`); `calendar-look.ts` has the
    week line, the columns ("You" last) and `stepOf`. `blocks.ts` gets it as `look`
  - An empty half hour is a slot (B536, `slot.ts`): a press opens New job with its time and tech
    (`openNewJob(undefined, slot)`). Not one that started or that a job touches. Mouse and touch only, no tab stop;
    closing goes back into that column. In Week a press beside the cards opens the day
  - No jobs (B558): the grid stays, with an `EmptyNote` over it while a time is left to book. An empty page keeps
    its frame (spec 2026-12-23-2100-empty-states)
  - A press on a job opens the jobs panel. Assign tech and Move (only with `job.assign`) open `AssignDrawer`
    (B147) in its place, one panel at a time: techs from `/v1/jobs/{id}/free-techs` (an erased one is named in
    `readFreeTechs`, B466), a dashed preview in the Day grid, `assignJob` or `takeBackJob`, a 409 `tech_busy` opens
    the Tech busy check (`PanelCheck`; anyway sends `allowOverlap`). Logic in `assign.ts` (rows, button, busy words and error
    reasons from `features/ui/assign.ts`, B263), state in `hooks/use-assign.ts`. `AssignJob` (door, B346) is the same
    panel for one job outside the calendar: it reads the job's own day, or says it couldn't open.
    Beside the page like a job (B470, looking: a dimmed page would hide the preview, which scrolls into view)
- `src/features/jobs/`: `/jobs`, every job of the business (B101, v4 B345, design/v4/jobs-table.png):
  views (`Segmented`), search (250 ms debounce, `q` only from 2 characters, in the POST body,
  never the URL), Filter jobs drawer (Date, Status, Technician, Payment), a chip per filter
  (`filter-chips.ts`), the table in bands and the job panel from the row (B374). `searchJobsTable` orders,
  groups and counts; `table.ts` says it in words (minutes move with `useNow`, no new ask).
  `hooks/use-jobs-pages.ts`: 25 a page, Show older jobs adds the next page by cursor; past Last 7
  days it drops only the filter's start (`up_to_today`, as days ahead come before earlier ones) and
  asks page one with the rows held plus 25 (100 at most). A row's
  button: Assign tech opens the panel on that job, Call is a `tel:` link, else Mark paid
  when the row has an `unpaidInvoice` (B373): `useMarkPaid` and `MarkPaidCheck` of the invoices door, keyed by
  business in `jobs-page.tsx`. Every ask sends `withUnpaid`. `/v1/calendar`
  (`days` 1) once for time zone and tech names.
  New look (B910, `useIsNewLook`): `JobsDays` and `JobsPills` in place of `JobsTable` and `JobsToolbar`, in words by `list-look.ts` (each job
  in its own day, `Needs you` only for what an earlier day left). A tech is picked in the line: `useGiveJob`, `TechPick`, `GiveCheck`, which Today uses
  through the door.
  Filters are page state. The job opens in the `@jovi/ui/web` `Drawer` (design/v4/side-panel): beside
  the list from 1200 px (`DRAWER_ROOM` on the page), over it below. `JobDrawer` puts the parts together:
  `head.ts` (title, facts, Call / Text / Map), `PanelBanners`, `WhoCanTakeIt`, `JobDetails`, `JobMoney`,
  `ClosePhotoCard`, the Estimate and Invoice cards, `JobHistory`; `footer.ts` says which buttons a status has. A done
  job starts with its Money. All from `GET /v1/jobs/{id}` (B157, `getJobDetail`, `gcTime` 0); until it
  answers only the row's head shows, with no footer. Who can take it (`new` / `offered`, `job.assign`):
  the free techs, Assign on each (`hooks/use-choose-tech.ts`, `assignJob`, the Tech busy check, B255),
  and Send to N free techs (`hooks/use-send-free.ts`, `sendOffers`; a 400 takes the refused tech out).
  A job a tech holds (`isHeld`, `job.assign`) shows `JobTech` instead: Change tech opens the same list, Move or Take back
  (`moveJob`, B789). The job is read again just before a move; on the way or arrived asks first (`MoveCheck`).
  Close the job (B321, `job.close`: the main button from accepted on; before `arrived`
  only with `job.view_all`, B521; `closeShown` in `close.ts` is the one place, also for the open form) opens
  the form in the same panel: rules shared with the phone in `@jovi/shared` `close-job`, words in
  `close.ts`, typed values per job in `hooks/use-close-job.ts`, the API's split in `use-close-preview.ts`,
  the send in `use-close-send.ts` (one per job, photo first, same body = same key). All three, the photo too (B648),
  send the tech the form opened for as `techId`: a 409 `job_tech_changed` closes nothing and the form names the new tech (B535). `finished-photo.ts`
  draws the photo again as a 1600 px JPEG (no EXIF), never sends the picked file.
  The open job stays when a view or filter drops its row (`hooks/use-open-job.ts`): never find it in the list.
  Once its detail is refused (`isRefused`, B733) the panel draws nothing of the job, and only a typed close stays open. A new check
  over the panel goes in `JobChecks` and is closed in `useNoChecks`, a new form in `openForm` asks `isRefused`: the hooks still hold the row.
  An assign, a send, a Resend, a cancel, a close, a correction or an edit that fails after the panel closed shows a banner on the page that names the job
  (`LateAssigns`, B443), on the calendar and Today too (`useLateAssigns`, B470). With its job open, the panel says it (`useLateSaves`: corrections, edits, cancels and Resends, B550, B587).
  A refusal acts only on the opening of the form it was sent from (`useVisit`): the job's id is not enough. A cancel or Resend that worked closes any check or list of its job; both go one per job (`useOnePerJob`). An offered job has Resend, the Resend to list (B297, `resend.ts`,
  `hooks/use-resend.ts`; a 400 marks refused rows). A done job's Money is the API's saved split, with the price told when it closed at another one (`toldLine`, B795)
  (`/v1/jobs/{id}/correction-preview`), and with `job.change_amount_after_close` Correct the amount
  opens the form in the same panel, dimmed (B240, `hooks/use-correction.ts`): the split for the typed
  amount (250 ms debounce), a Reason (B259), Save sends `correctJobAmount` with one Idempotency-Key
  per amount, percent and reason. A 409 `parts_above_amount_not_confirmed` opens "Are you sure?" (B267,
  `parts-confirm.ts`): Save anyway resends the same key with `confirmPartsAboveAmount: true`. An open
  job's Money (`team.manage`) is the quote or the type's range and the tech share with Change (B296,
  `hooks/use-job-share.ts`, `share.ts`, `setJobPercent`). Every save reads `["jobs"]` again;
  a close or a correction also the customers and the balances, when it lands (`read-again.ts`).
  In the new look (B905, `isNewLook` of `useJobPanel`) the same panel has tabs (`JobTabs.tsx`, words in `look.ts` and `job-page.ts` of
  `@jovi/shared`), its own footer (`look-footer.ts`: the person's next step, or Call the tech), and one question in place of the close form for an
  owner's own job (`CloseQuestion.tsx`, `close.question`). Banners stand over the tabs, never in one.
  Edit job, Resend, Correct the amount and Close open in the job's place, dimmed (`openForm` in `JobDrawer`):
  one `Drawer` element whose `subject` changes, so it still knows what opened it. Filters is a typing panel over the
  page. The checks over it are `PanelCheck` (B549); the photo is a `Dialog` sized in `jobs.css`.
  `JobsPanel` is the page without hooks (not in the door)
  Another page opens a job in its own panel through the door (B469): `useJobPanel` (call it always, nulls
  when none is open; `listed` is the row found in the page's list at each render, never a copy, `listedAt`
  that list's `dataUpdatedAt`), `JobPanel` (`back`, `returnTo`, `isFromCustomer`) and `LateAssigns` at the top of the page. A list that shows jobs
  sits under `["jobs", ...]`, so every job action reads it again
  A This month drill (B266) comes in the URL search (`/jobs?month=2026-11&payment=cash`, route
  `validateSearch` `jobsSearch`; outside a router there is none): `drill.ts` adds its value and
  the month's `doneFrom`/`doneTo` (business zone) to the body, the drill's value winning over a
  drawer pick of the same filter, and words one chip; ×, Clear all or a business
  change go to `/jobs`. `gotAway=true` (B523, from What got away) sends `cancelKinds` without
  `made_by_mistake` and `canceledFrom`/`canceledTo` in place of the done range
  `/jobs?view=unpaid` (B463, `UNPAID_JOBS_HREF` in `ui/`, read by `linkedView`) opens the Unpaid view; any move
  to another view goes back to `/jobs` (`useLinkedView`).
  `/jobs?estimates=waiting` (B594, `ESTIMATES_WAITING_HREF`, the Estimates card's "Follow up on 2") is a drill with no
  month (`PageDrill`): it asks `estimateWaiting`, and its rows show the estimate's total
  `/jobs?job=<id>` (B438, `jobHref`, read by `linkedJob`; any of the three above wins) opens that job's panel and keeps the
  filters (`hooks/use-linked-job.ts`): a job the list doesn't hold is found by its number
  (`findJobRow`, page after page, at most 10, the calendar and Today too, B699); closing it or picking anything
  else goes to `/jobs`
  `/jobs?job=<id>&business=<id>` (B708, no business picker: ADR 0010) opens a job of another business over the same list:
  `useOtherJob`, a second `useJobPanel` that asks, says times and writes for that business only and waits for its zone.
  `JobPanel`'s `otherBusiness` puts its name first in the facts and `?business=` on the Estimate and Invoice links.
  Those pages read it with `pageBusiness` (`features/ui`); a bad one opens nothing, never the first business
- `src/features/estimates/` (B334): `/jobs/$jobId/estimate` (`EstimatePage`) and `EstimateCard`, the job drawer's
  card (jobs passes it into `JobDrawer`; estimates never imports jobs). Both need `job.close` and share
  one read (`estimateQuery`, under `["jobs"]`, `gcTime` 0; null once refused). Form rules come from
  `@jovi/shared`. `hooks/use-estimate-editor.ts` holds the typed text over the estimate it started
  from (`base`), so a background read never changes it; one action runs at a time; a save or send
  reads again first and stops if `updatedAt` moved. A save sends the `updatedAt` of `base`, a send and a
  decision that of the estimate their check showed (B486, B417), never of a later read. `estimate_changed` on a
  save reads again (did a lost save land?), else keeps the typed text under the conflict banner; `useActionKeys` (`features/ui`) keeps one Idempotency-Key
  per action and body. A new one starts with
  the business's tax rate (B487, `taxRateQuery`, only with `business.manage`; the page waits for it), which is not typed text. Amounts are the last saved answer, else "—". Shared with invoices from `features/ui` (B562): `useTypedForm`, `useOneAction`,
  `PricedItems`, `TaxAndNote`, `CustomerCard`, `ConflictBanner`, `priced.*` words. `useLeaveCheck` asks before unsaved
  text is left, except for a REPLACE (the gate at the end of a session). "Send by email" emails the customer a link to approve or decline (B333)
- `src/features/invoices/` (B336, B562, B373): `/jobs/$jobId/invoice` (`InvoicePage`) and `InvoiceCard`, the job drawer's card
  (Create invoice until there is one, none on a canceled job; `JobPanel` passes it in with the Estimate card). Both need `job.close` and
  share `invoiceQuery`: the current version, the one a draft fixes, and each version already seen, all read
  again together. `invoiceActions` is the table of what a version offers; it, `versionOnPage` and the
  calls are in `@jovi/shared` (`invoice-rules.ts`, `invoice-writes.ts`), for the phone too (B563).
  `hooks/use-invoice-actions.ts`: one action at a time; the page stays on the version the API answered, then
  reads again. A refusal (`REFUSALS`) closes the check and reads again; any other failure keeps it open. A save
  sends the `updatedAt` its text started from, a send that of its check (B570): no read before; `invoice_changed` reads again. `use-focus-back.ts`: the focus after a check.
  `use-mark-paid.ts`: the same check from a list, which holds only id, number and total.
  Cancel invoice and Delete draft (B591, `cancelOf` in `invoices.ts`, `job.change_amount_after_close`) are not in `invoiceActions`: the
  phone draws from that table and has no check for them. A canceled one is `replaced` with `canceledAt`: show `invoiceLook`, never
  `status`. A deleted draft may leave no invoice: `onArrive` hands the line and the focus to `CreateInvoice`.
  Looking makes nothing: `CreateInvoice` sends `createInvoice` on a press and the API picks the lines. A draft is a form
  (`use-invoice-draft.ts`). `versionOnPage`: typed text
  keeps its draft on the page. `use-paid-way.ts`: a send asks how it was paid, a done job's method is picked
- `src/features/customers/`: `/customers`, the business's customers (B105, v4 B348): `PageSearch` (same rules
  as jobs), a `DataTable` 25 at a time from `POST /v1/customers/search` (Show more customers joins the next page
  by cursor, `heldPage`; an open customer stays), and the customer in the shared side panel (B469, design/v4/side-panel): Spent with you, Jobs and Last job
  from `POST /v1/jobs/search` (`customerId`, newest first, "Show more jobs"), Details, and "New job for
  Sarah" (`useOpenNewJob`). Needs `customer.view` and `job.view_all`. `?customer=<id>` (route
  `validateSearch`, B255) opens that customer, from the list or `getCustomer` (404: "This
  customer is no longer available"); closing drops it. A job opens in the same place (`openJobId`, never in
  the URL); leaving it reads `["customers"]` again. Two panels take each other's place, so focus on closing
  goes back through `useReturnFocus` (`features/ui`). Logic in `customers.ts`;
  `CustomersPanel` is the page without hooks
  Filters (B1002, new look only): rules and words in `customer-filters.ts` of `@jovi/shared`, the state in `use-customer-filters.ts`. A press on a head
  sorts; cards have no heads, so the sort is in Filters there. Pills, search and Filters stand in `ListTools` (`features/ui`), as on Jobs
  A job's notes stand under its line as the API sends them (B650, they can hold a gate code): a refused jobs read drops every
  page, a refused `getCustomer` hides the notes until it answers again (`withoutNotes`)
  Nobody yet (B560): heads, `FirstCustomer` and outline rows, no search box; no match keeps both and adds Clear search.
  New look (B915): Latest over the rows, the panel has Jobs and Good to know.
- `src/features/imports/` (B856, design/v4/import-jobs): `/jobs/import`, past jobs from Excel or CSV. The API reads the
  file again on every change and decides; the page holds no rule. An old answer is dropped (`turn`), one yes has one id.
  `left-out-file.ts` guards cells a sheet would run. Template: `pnpm --filter @jovi/api import-template`. A job with
  `imported` has no time, split, invoice or correction: check it before a new card or button on a job
- `src/features/insights/`: `/insights` (B460) and one tech's page `/insights/techs/$techId`, both
  from `/v1/insights/owner` (first business with `analytics.view_all`; `techId` for a tech). The
  API picks what each card says (`title.kind`) and every number; `ownerInsightWords` in `@jovi/shared`
  (B461, the phone uses it too) turns an answer into words and sizes, `owner.ts` adds links, tips and tables, `components/*Cards.tsx` draw it. Rows and "See the 5 jobs" (What got
  away, B523) open `/jobs` by `jobsDrillHref`. Under 10 jobs ever: `FirstJobs` in place
  of the charts; payroll, the exports and the month picker stay. Settle up shows only when Money shows the business
  (`showsInMoney`). The
  tech's phone, balance and the business's name are their own asks (`use-tech-facts.ts`); one that
  fails just doesn't show. The month picker (`monthChoices` from `@jovi/shared`, as the phone) and
  Export to Excel (`/v1/exports/jobs`, the month's done and
  canceled jobs by `monthBounds`, downloaded by `downloadFile` (`features/ui`); `hooks/use-export.ts`, shared
  with History, runs one at a time per business: runs live in the mutation cache keyed
  `["insights", "export", businessId]`, so a business change or remount keeps them running and
  shows none of A's state on B, B217; a month or year pick keeps a running export, and its
  banner shows only on the month or year it asked for, B213; B303: the count is read first by
  `searchJobs` `limit` 1, above `EXPORT_INSTANT_MAX_JOBS` the ask goes to `queueJobsExport` with
  a uuid made per press (a retry of the same POST reuses it; an instant 422 `export_too_large`
  after a count of 2,000 or less is queued the same way, B312), "Building file…" and an info banner
  while `getExport` is asked every `EXPORT_POLL_MS` (visible, online; by the export's own
  business), a building run stays in view across years and businesses). Logic in `insights.ts`;
  `/insights/compare` (B190): Compare periods, two
  months in the URL search (`month`, `with`, read by `compareMonths`, changed by navigating), one
  `/v1/insights/month` call per month plus the no-month call (menus' anchor, 24 months); its
  Difference and History's vs prev. share `difference`. Logic in `compare.ts`; `ComparePanel` is the page without hooks.
  The month of `/insights` and a tech's page is the URL search `month` (`insightsSearch`; the menu navigates; a business
  change replaces it with `/insights`, B212; the first id and none then the same id are not a
  change, B216).
  Unpaid and Estimates (B463): their own ask of today's numbers (`use-money-to-act-on.ts`), whatever month shows,
  not under 10 jobs ever and not on a tech's page. Rows and words in `money-to-act-on.ts`, cards in `ActOnCards`;
  both cards' buttons to Jobs show by `canSeeMoneyJobs`
  Customers who come back (B465): the third card of that row (`ComeBackCard`) and its page `/insights/customers`
  (`useReturningCustomers`, month as Insights' through `use-url-month.ts`). Two reads: `getReturningCustomers` for the
  shown month, and `listCallAgain`, always as of today and never asked without `customer.view` in the same business
  (`use-call-again.ts`). Words and rows in `returning-customers.ts`. Under 10 jobs ever the page goes to Insights
  Every read of this feature goes through `hooks/use-read.ts` (B566): a 403, 404 or `no_business` takes the place of what
  is held, so a later failure can't bring it back, and drops every other held answer of that business (what is on
  screen is asked again). The key's third part is the business. Never call `useQuery` for a page's read here
  `/insights/history` (B189): Monthly archive from `/v1/history/months`, years (`Segmented`) from the URL
  search `year` (`archiveYear`), a row per month that opens `/insights?month=…`, vs prev. by
  `difference`. No month with a job (`archiveEmpty`, B215): design 07 Empty, no years or table.
  Money's Look back links to it. Logic in `archive.ts`; `ArchivePanel` is the page without hooks
- Jobs to settle (B670, `/money/to-settle`, `JobsToSettlePage` in `features/money`): every job with open money, customers first,
  then a band per tech. The API counts and sums (`GET /v1/jobs-to-settle`). Its key starts with `["jobs"]`, so each job action
  and Mark paid read it again; a settle-up does it by `readSettledAgain`. Order, sides and "2 jobs, then more" are in
  `@jovi/shared` (`jobs-to-settle.ts`), shared with the phone. All its state is under a `key` of the business, so call `useJobsToSettle` inside it
- `src/features/money/`: `/money`, balances and settle-ups (B102, v4 B347; in the new look B913 `NewMoneyBody`: two groups,
  past settle-ups, Look back as a tab): Techs owe you / You owe
  (`StatStrip`), the Settle up table with a row per tech from `/v1/balances` (first business with
  `balance.view_all`), Look back (links to Insights, only when it shows the same business), and the
  history table from one `/v1/settlements` per tech (10 newest) opening a read-only settlement.
  Both are `DataTable`s with one band, cards under 900 px. A tech, a settlement and the questions open in the shared
  side panel, beside the page (B470, `openPanel` in `money-page.tsx`); answering a question dims it. A row opens the tech drawer with open
  lines (`/v1/ledger-entries`, 20 a page) and Close week (`settlement.manage`, one Idempotency-Key
  per confirm step, `settle.ts`; the step keeps the amount it opened with and sends it as
  `seenBalanceCents`, a 409 `balance_changed` closes it with a note, B441); its Settle up button opens the same drawer on the confirm step,
  sends nothing, and does nothing while offline or stale (`canSend`). A late answer changes only its
  own tech's step in its own business (`use-settle.ts`); a failure or that refusal with no open step is the page's
  banner. Every query sits under
  `moneyKey(businessId)`, so a settle-up reads all again. Open fix requests (B196,
  `/v1/fix-requests` `state` open, 20 a page): a questions line under the header opens a read-only
  questions drawer, a tech with an ask reads "(disputed)"; logic in `questions.ts`. The open drawer
  is never empty (B214, `questionsDrawerState`): asks, loading, error with Try again, or none open.
  Accept and pay (B241, `job.change_amount_after_close` in the page's business, else read only):
  one ask opens its answer view at once, several show a button each (Cancel goes back); New
  amount, the API's split (`previewJobCorrection`), then `correctJobAmount` with the tech's note
  as reason (cut to 300, no note: the chip words), one key per ask and amount; success reads
  `moneyKey` and `["jobs"]` again. Logic in `accept.ts`, state in `hooks/use-accept.ts`. Word-free balance logic
  (`balanceTotals`, `compareBalances`, `settleSide`) is in `@jovi/shared`, shared with the phone.
  `/money?settle=<techId>` opens that tech's confirm step and `?questions=open` the questions drawer
  (B346, `url.ts`, `hooks/use-url-drawer.ts`), once per URL, after a read of this visit
  has ended (`readEnded`: `!isFetching` is also true while a read is paused), sending nothing;
  `?tech=<techId>` opens that tech's balance, read only (B670);
  `&business=<id>` of another business, or not an id, opens nothing;
  closing drops them
- `src/features/find/`: Find (B911, new look only), a file of its own like New job. `find.ts` says the groups, `api.ts` reads the lists' own searches
  (`gcTime` 0: what is typed is a person's). The shell opens it (`useFind`) with `menuPages` of `nav.ts`: a new page of the menu is there by itself
- `src/features/new-job/`: New job (B380, B859, `design/v4/new-job-any-order/web.png`), the form in the
  shared side panel, opened by the toolbar's button or `useOpenNewJob()`; any order works. Rows: the latest customers
  (`customer.view`), Phone and Name, Address, Job type (4 chips, then More) with its questions, When, Who gets it, Price,
  the note; the rest is `MorePart`. The rules are shared with the phone: `new-job.ts`, `new-job-customer.ts` and
  `new-job-who.ts` in `@jovi/shared`
  - The main button is never off: with something missing it is "Next: …" (`missing`), and a press marks and goes to it
  - `customer-search.ts` and `use-customer-search.ts`: who fits the typed digits, name or address. A picked customer goes
    through the same lookup as a typed number. `withoutCustomer` takes their note and email with them
  - Who gets it: `whoCard` draws `PickCard`; `settledPick` is what the picks mean now (a tech who left, nobody free)
  - `NewJobForm.tsx` is a file of its own: the shell asks for it 1.5 s after it shows
    (`components/NewJobLoader.tsx`). A test that opens New job needs `beforeAll(loadNewJob)`
  - New look (B908, `isNewLook` from `ShellLayout`): `NewJobSheet` draws the same `useNewJob` and `useWho` as one search (`WhoIsIt`),
    times to press (`WhenChoices`) and the team's day beside them (`TeamToday`, said by `team-day.ts`). Under 1000 px, or
    when the day can't be read, `PickCard` is there. A rule goes in the hooks, so both looks send the same job
  - Who is free (B501): one `sendOffers`, the API skips who can't get it. Now: the ids on screen with
    `only: taking_offers`; a later time: the ids `listTechsFreeAt` said with `only: free` (B499), or no ids
    while it is not known; no board: neither. `use-who.ts` asks once time and length rest 250 ms and shows only
    the answer for the form's own time. `dispatch.ts` keeps the created job, so Try
    again sends only the step that failed
  - The draft lives in the tab's `sessionStorage` per person and business (`draft-store.ts`); Cancel, X
    and Escape keep it, a made job and the end of the session clear it (B390)
  - `filled` in the draft names the fields the API gave (lookup, opened for a customer, one of their addresses). A refused lookup
    empties them, on the form and in the tab (B700); a change by the person takes the field out (`withFilled`, in `update`)
  - From a calendar slot (B536, `withSlot`): nothing is saved, the lookup's fill neither, until the person changes something
  - The business can change while a send is on its way (B519): A's form is gone, so what failed goes to
    `onLate` and the shell shows it as a banner until Close, naming the job and its business (`outcome.ts`)
  - Logic in `form.ts`, `who.ts`, `when.ts`, `dispatch.ts`, `outcome.ts`; state in `hooks/`. `Fields.tsx`,
    `LengthChips.tsx` and `looks.ts` are for Edit job until B470
- `src/features/team/`: `/team`, waiting invites (`WaitingTable`) over the members (B103, B479) from `/v1/members` and
  `/v1/invites` (first business with `team.manage`), both under `teamKey(businessId)`. A tech's
  row opens the tech in the shared side panel (B245, B469, `hooks/use-member.ts`, logic in `member.ts`):
  Balance (`balance.view_all`; Settle up is `moneySettleHref`, only when Money shows this business) and
  Today (`job.view_all`, the business's day) from `hooks/use-tech-facts.ts`, each failing on its own; a job
  of Today opens in the same place (`hooks/use-tech-job.ts`); tech share
  (business default from `GET /v1/businesses/{id}/split` (B254; no number until it answers),
  or a custom whole percent with − and +;
  Save share sends `setMemberPercent`, shows only after a change and keeps the panel open), turn off with a confirm listing the tech's open jobs
  (`searchJobs` + `useBusinessDay` for the zone; accepted jobs will need a tech again, started
  ones stay, B256), turn back on, and for a turned off tech when the shown business's actions
  hold `team.erase` an Erase part with a confirm (B282, `eraseData`, `EraseDialog`; 200 closes
  the drawer as the person leaves the list). Rows of
  those who manage stay read only (`rowOpen.canOpen`). Owes you (B348) is one `listBalances` for the page and the
  panel (`useBalances`, only with `balance.view_all`; a failure or refusal hides only the amounts). The search
  (`searchTeam`: name, phone, email) filters what was read, asks nothing and is page state. Invite a tech and a waiting invite open in one
  typing panel (B479): `hooks/use-team-invites.ts` says which is open, `InviteDrawer` draws around the
  shared form of `features/ui`, `hooks/use-cancel-invite.ts` is Cancel invite. A 403, or a 404 of a
  read or a new invite, hides every row until Try again; a 404 of a resend or cancel only means the
  invite is gone. Logic in `team.ts`; `TeamPanel` is the page without hooks.
  Past members (B305): with `team.erase`, `GET /v1/past-members` under `teamKey` (part of the
  page state; not sent without it) shows a section under the team when not empty (words in
  `past-members.ts`, dates in the business zone); Erase data opens the same `EraseDialog`
  (plain props) through `hooks/use-past-members.ts`; once erased its button goes, so the focus goes to the open panel (`openDrawer`)
  or else the page's title (`pageHeading`)
  Only the owner, no invite out (B560): the table's `next` row invites the first tech.
  New look (B915): where each tech is now comes from `techsNow` of the jobs feature (`/v1/board`), the panel has tabs.
- `src/features/brand/`: `AppLogo`, icon and name (`collapsed`: the icon alone). Every logo on the web is
  this one; its own feature, so auth can use it with no cycle through `ui`
- `src/features/ui/`: web components (the old `Button`, which no feature imports now (B588; use the one of `@jovi/ui/web`), `PageHeader`, `PanelCheck` (a check over a side panel: the `@jovi/ui/web` `Dialog` with `stay`, the way back, `go`, the way on, and `main`, which of them is the main button, B549; its focus is `useOpenerFocus`: back to the opener, or the panel when that is off or gone), `TextField`, `Pill`, states, banners,
  `PageSearch` (a page's search box), `ShareChoices` (default or own percent)), the invite form
  (B479: `useInvite` holds the steps form, again, ready and ended, `InviteBody` draws them, `invite.ts` the words and calls; the rules (contact, ways, days left, expired, how a resend ends) are `@jovi/shared`'s `invite-rules.ts`, B554; the join link stays in the hook's state, never in a cache; its dates are in the business's zone, none until it is read, the browser's only when that read fails, B603), `pageState`, `phoneText`, `myLoginQuery` / `myBusinessesQuery` (one read each, shared by key), `useOnline`, `useVisible`, `useNow`,
  `ShareChoice` / `percentBody` (B296; team uses it too, B308), `useDebouncedSearch`, `ContactLinks` (Call, Text and Map of a panel, B469; Map is a menu of map apps from `mapApps` in `@jovi/shared`, B789), `useCopy` (copy a text, says Copied for a moment, B789), `useReturnFocus` (a panel a Cancel button takes away gives the focus back only through it), `NewJobOpener` / `useOpenNewJob` (the shell's New job drawer, null outside it, B286; with a `NewJobCustomer` it opens filled in for them, B380; with a `NewJobSlot` second, at its time and tech, B536), `centsOfText` (typed money to cents, from `@jovi/shared`), `drawerCard` / `drawerCardTitle` (a card in a drawer), `priceRangeText` ("$95 to $185", B310), `useBusinessDay` (time zone from one calendar day) and
  `firstBusinessWith` / `viewAllBusiness` (the business an owner page shows; an optional action,
  default `job.view_all`), and the assign helpers the calendar and job drawer share (`assign.ts`:
  `rangeText`, `techRow(s)`, `mainButton`, `busyText`, `failureView`, B263), and the correction
  pieces the job and questions drawers share (`correction.ts`: `correctionCents`, `changeText`,
  `correctionErrorText`, `readCorrectionPreview`, `saveCorrection`; `useSettled`, B241). Look here before writing a component or a page hook
- `ApiFailure` / `valueOrThrow` / `codeOf` come from `@jovi/shared` (`contract/api-failure.ts`),
  so a failed call throws its code for TanStack Query. No web copy (B279)
- `src/styles/tokens.css`: CSS variables from the shared tokens. Written, never edited
- `src/styles/fonts.css` + `public/fonts/`: Inter self-hosted (B339): one variable Latin woff2,
  `font-display: swap`, never preloaded (Apple devices show their own font, B365); `fonts.ts` holds
  the file name. The font list (`--font-family`) comes from `@jovi/tokens`. Update the copy from `@fontsource-variable/inter` (a test pins it)
- Never write `#` plus 3 to 8 hex digits anywhere in `src/` (comments and test names too): the
  raw color test fails on "PR #516" or "issue #282". Write "PR 516", "issue 282", "job number 1043"
- `src/i18n/`: every word on screen, `t("key")`; `personName(name)` for a row with a person id
  and a null name ("Removed person", B283)
- `test/`: test helpers that use vitest (`auth.fake.ts`, `board.fake.ts`, `react-tree.ts` for pages in node). Outside `src/`, since shipped code may
  not import dev dependencies (`pnpm boundaries`)
- Standard: `@agent-os/standards/web/app.md`

## Commands

```bash
pnpm --filter @jovi/web dev        # http://localhost:5173, reads public/config.json
pnpm --filter @jovi/web build      # static files in dist/, config.json included
pnpm --filter @jovi/web typecheck
pnpm --filter @jovi/web test       # vitest: node project + dom project (*.dom.test.tsx, happy-dom)
pnpm --filter @jovi/web tokens     # rewrite src/styles/tokens.css after a token change
```
