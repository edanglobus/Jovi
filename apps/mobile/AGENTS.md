# Mobile app (apps/mobile)

Expo app for iOS and Android. Owner and technician share one app with 4 tabs: Today, Jobs,
Money, Me. The owner web is a separate app (`apps/web`, ADR 0016): never build web-only screens
here, and never import from `apps/web` (share through `@jovi/shared`).

## Expo changes fast: do not trust your training data

Before writing code that touches an Expo, EAS or React Native API:

1. Read the `expo` major version in `package.json` (now 58)
2. Read the matching docs: `https://docs.expo.dev/versions/v58.0.0/`
3. For anything else, start at https://docs.expo.dev/llms.txt

## Layout

- `src/app/`: routes only (Expo Router). `_layout.tsx` files define navigators. A route renders a
  screen from a feature, nothing more
- `src/features/<f>/`: screens, hooks, API calls of one feature. `index.ts` is the door
- UI from `@jovi/ui` only, no `className` here (lint): classes work only in `packages/ui`. Types and schemas from `@jovi/shared`
- `src/i18n/`: every word on screen, `t("key")` (`standards/global/constants-and-text.md`);
  `personName(name)` for a row with a person id and a null name ("Removed person", B283)
- Standards: `@agent-os/standards/mobile/features.md`, `components.md`, `ui-and-design.md`

## Shell (B351, `features/shell`)

- The tab bar and its "+" float over every tab. A tab's content ends with free room under it: `TabScreen` gives it. A
  list that scrolls itself says `isList` and takes `useTabHead()`: `head` first in the list, `onScroll`, `endRoom` for its `paddingBottom`
- Numbers (B823): `useNeedsYouCount` (`features/search`) is the red number on the Jobs tab, the same one as its Needs you chip; the
  bell on Today counts the new ones of the newest page of notices. Both keep still behind another page and in the background
- A toast goes in `AboveTabBar` in `app/(tabs)/_layout.tsx`, so it shows on every tab
- A route that opens as a sheet uses `options={fullSheetOptions(Platform.OS)}` in the root layout, or `sheetOptions([0.6, 1])` for
  its own heights: never with a `footer`, an iPhone draws it over the last rows.
  Long typed flows stay `modal`
- "Who should take it?" (B377, `features/who-takes-it`): any screen's Assign button pushes `whoTakesItRoute(job, businessId,
businesses)`; null means no button. The sheet reads every query again when it worked, so an opener does nothing
- Jobs (B505, `features/search`): `jobs-tab.ts` has the chips, what to ask, the groups, row words and buttons; the web's rules for
  pages and groups are shared (`jobs-table.ts`). `readJobsPage` answers a 403 or 404 as `refused`, never as an error: TanStack Query
  keeps old data under an error, so names would come back when the next read gets no answer. Rows stay while other filters
  load (`keepRows`, B557), never those of another right, business or day
- Unpaid in Jobs (B589): the table is asked with `withUnpaid`, so its `paidCents` has no unpaid money in it. Mark paid is
  `MarkPaidCheck` from `features/invoices`, as in Jobs to settle, over the row's own invoice; a job closed as not paid (B933) opens
  `MarkJobPaid` from `features/not-paid` instead, also when it has an invoice. `unpaidJobsRoute` (`features/job-routes`) opens Jobs with a chip
  on: Jobs reads `view` once and takes it away, or the same link would do nothing the next time
- Calendar (B506, `features/calendar`, opened from Jobs): `day-list.ts` words the week, the techs, the day and its free hours;
  `calendar-read.ts` has one read per business and week, the states and which parts show. Days follow the answer's time zone. It
  can't import `features/job-routes` (circular through Owner job), so `app/calendar.tsx` gives it `jobRowRoute`
- An owner closes a tech's job (B522) on the tech's close page: `CloseJobScreen` with `owner`, the words in
  `tech-job/owner-split.ts`. Owner job can't import Tech job (circular), so `app/owner-job/close` hands the page in
- A job's page in the new look (B902, `features/job-page`): `JobFrame` (way back, big buttons, tabs, one floating button), the step
  line, History and the rows that copy. Owner job and Past job each pick `OpenJobTabs` / `ClosedJobTabs` by `useIsNewLook`; the reads,
  the sheets and the words of the money are the ones of the old page
- Owner job and Past job: a refused read is `orRefused`'s answer (B713), so the job leaves the screen and stays gone. Close what was
  open over it too. Only a 0% share asks the team if an owner has the job (B710)
- Owner job shows an open job only (B584): a done one becomes Past job, a canceled one says so. A link may open it for any job
- Shared by the pages (B354): `EditPage` (back, title, fields, Save over the keyboard), `ReadNote` (loading, failed, offline, with a
  button that asks again) and `backOr(href)` (back, or `href` when a link or push opened the page)
- A page under a tab is `BackPage` (B820): `title` and `parent` `{label, href}`. Its Back names the page it was opened from, and the
  parent when nothing is behind it. A new page with a fixed title goes in `pageNames` (`shell/page-back.ts`), else pages opened from it say "Back"
- `api` answers `session_ended`, with no `status`, once the person who called has left (B697). It is not a refusal: a write may have
  landed, so code that keeps work on the phone treats it like no network
- The same sheet moves a job a tech holds (B786): push `changeTechRoute`, null when there is no Change
- Directions (B787): `openDirections(address, onFail)` from `features/map-apps`, never a maps link of your own. On an iPhone it is an
  action sheet, so over a closing Modal it needs `sheetHandoff` too. A new map app needs its scheme in `app.json` and a new build
- Copy (B788): `CopyCard` and `copyText` from `features/copy-details`; the job as text is `jobCopyText` from `@jovi/shared`
- From one sheet to the next: `sheetHandoff` from `features/shell`, as an iPhone can't open one while another closes
- Money's Look back (B381, `features/money`): a feature adds a row with a plain function behind its door that gives
  `{id, title, line, icon, href}` or null, like `historyLookBack`
- Jobs to settle (B670, `features/money`, `app/jobs-to-settle/[businessId]`): the key is `jobsToSettleKey`; whatever closes a balance
  or an invoice reads it again. Settle up is Money's own desk (`use-settle.ts`), one for the whole app: a test signs in after it
  starts, or the desk keeps the last test's query client. Mark paid is `MarkPaidCheck` from `features/invoices`: show it to open it;
  a test mocks that door with `invoices()` of `test/screen.fake.ts`
- Settling from old balances (B711): `savedView` (`features/money/saved.ts`) is the one rule for "old" (offline, or the last read
  failed for any reason). A screen that settles shows `SavedLine` and gives `canSend` to its button and to `SettleConfirm`
- Refused (B731): in Money, settle-ups and History a 403 or 404 is the read's answer (`orRefused`), and `pagesOrRefused` makes one
  refused page refuse the whole list. Refused balances also empty the settle desk (`desk.drop()`), so no name comes back with them.
  The read itself takes every held copy of what was refused (B743, `orRefuseHeld` in `features/shell`), so a list left before its
  refusal lands goes too. Month detail's numbers have their own key, `historyMonth`; every reader of `historyMonths` uses the same wrapper

## Opening (B1030, `features/opening`)

- `OpeningPage` (blue, the logo draws itself) stays over the tabs until Today calls `useDayIsReady(true)`, 3 s at most. A new Today
  page must call it. Its first frame is the phone's start screen (`app.json`, `splash-logo.png` by `scripts/brand-icons.mjs`): change both
- The day shows from `opening-copy.ts` (secure store, same day, same person) before any answer. A read of Today that should be there
  at once goes in `KEPT` with its schema. Own jobs and their customers never: they come from `my-schedule`'s saved reads (B433)
- The session starts from what the phone holds (`heldSession`), maybe with an old token. `api` sends nothing without a token that works

## Today (B352, `features/today`)

- Jobs in the new look (B948): `search/jobs-look.ts` says a row and a group's color, `jobs-tab.ts` the words and buttons of both looks. The
  shell `BottomSheet` has an X there, so a sheet with only a Cancel under it leaves that button out (`useIsNewLook`)
- Two pages until B920 (ADR 0028): `TodayPage` picks. The new one is `OwnerDayScreen` (B899): `use-owner-day.ts` reads,
  `ownerDay` of `@jovi/shared` says what matters most and each job's step, `features/board/day-look.ts` words it
- The new Today of a tech is `TechDayScreen` (B900): `tech-job/tech-day.ts` words the day, `tech-job/offer-rail.ts` holds the
  offers between press and answer (Undo, Taken, a no kept on the phone), for the owner's page too. Its words are in the
  business's time zone. Test data of a tech's day: `test/today.fake.ts`
- `today.ts` says which parts show and in which order. The owner's cards are in `features/board`, the tech's in `features/tech-job`
- `features/job-words` has what Jobs and Today both say about a job (title, late line, money): plain `.ts`; which page a row opens is `features/job-routes`, apart, as those pages use the words too
- Two parts or more that can't load give one note with one Try again (`shownParts` in `today.ts`, B821): a new part
  that reads goes in there
- A 403 or 404 to a read that has names is data, not an error: `orRefused` and `isRefused` from `@jovi/shared`
- Today reads My schedule from memory. A job that closed, moved or left goes through `dropEarlierRow` or `showMovedRow`
  (`features/my-schedule`), or its card stays until the next read
- Reading every query again must not measure an offer again: its distance has `staleTime: "static"`, as the
  API allows 10 an hour. Invalidate only the keys a change touches
- A new open job must be behind some row of the board (`open-jobs.ts`), or nobody can cancel it from the phone
- A yes to an offer is never kept to send later: someone else may have the job by then. In the new look (B900) a no is kept on
  the phone (`offer-rail.ts`), as it takes nothing from anyone: it goes with the next read that still has the same offer open,
  so one that was answered on another phone, taken or sent again since is only forgotten
- A tech's page with one thing on it (offer, message, failed read) uses `FullPage` in `tech-job/components`: long text scrolls (B642)

## Setup (B473, `features/set-up`)

- A person with no business gets "Start your own business" on Today, then `/set-up`: the trade, then the name and phone. `makeBusiness`
  in `@jovi/shared` makes it for both apps. The rest is Get started's until setup's next steps are built
- The business id is kept on the phone per person (`keptBusinessId`): a retry after a restart must send the same one

## Insights (B461, `features/insights`)

- `/insights`, one tech and the four parts are for `analytics.view_all`, the first such business by id (`insightsAccess`).
  All read `getOwnerInsights` through `use-owner-month.ts`; the parts use Insights' own key, so they ask nothing new
- The API decides numbers, order and titles. Words, rows and sizes come from `ownerInsightWords` in `@jovi/shared`, which the
  web uses too: change a sentence there. Words only the phone says are in `en.ts`
- Unpaid money and estimates (B593, `money-to-act-on.ts`) are today's under every month: a read of its own with no month in
  its key, asked only while a month shows. A 403 or 404 takes the card away; a failed read leaves the rest of the page
- Customers who come back and Call again (B465, `customers-back.ts`): `returningCustomerWords` in `@jovi/shared`, as the web.
  Names and phones need `customer.view` too. A page opens with what Insights holds, so a refusal goes through `dropCustomers`:
  never `resetQueries` on a read with `initialData`, it would bring the old answer back.
  The list refused: `dropBestCustomers` takes the names out of every held month

## My month and My week (B462, `features/insights`)

- An employer is a business where the person sees only their own balance (`balanceBusinesses` in `@jovi/shared`). It has My month;
  Insights (`insights.ts`) is for the businesses they run
- `my-month.ts`, `my-week.ts` and `compare.ts` ask, word and size; `own-pay.ts` is what they share. Never add two employers' money
- A refused read is `{ refused: code }`, as in Team. Keys start with `ownPayKey(userId)`, with no `placeholderData`: a month must not
  show another month's numbers

## Me, Account and Notifications (B354)

- `me-links.ts` has Me's own rows, `EditField.tsx` the fields of Account's edit pages, `EmailedCode.tsx` the emailed code of both flows
- The inbox: a row with nothing to do has no `onPress`. `notifications/hear.ts` says what each person hears about when it is empty:
  it follows what the API sends, so a new category changes it too
- Today opens "Don't miss a job" by itself once per person (B790, `ask-once.ts`), and never over the join sheet: something new that opens
  over Today by itself goes in `isBusy` of `useAskAfterJoining`

## Appearance (B674 to B676, `features/appearance`)

- Every color comes from `themed()` or `useColors()` of `@jovi/ui`, never from `tokens.color` (lint). Look at a new screen in Dark too
- The look and background are this phone's own: two words in secure-store, kept after sign out, never sent. Log in and `/join` are
  always light and clean (`useLookOnPhone` in the root layout)
- The background fills the four tabs (`usePageBackground`), never a page under a tab. `MascotStreet` and `Scene` in `features/brand` draw it. Cards are
  `bg.card`; words with no card use `useWordsBack` of `@jovi/ui`. The mascot stands on Today only: a new card there that shows him must
  count in `hasMascot` (`TodayScreen.tsx`), or there are two
- The clock (B1040) is kept beside them. Word a time with `formatTime`, `hourText` or `hourSpan` of `@jovi/shared`, never with your own "AM",
  and when it is drawn: a word made as the file loads keeps the old clock. A phone picker takes `iosClock()` or `androidClock()` (`features/picker-field`)
- To see screens in Dark without a phone: agent-os/learnings.md, 2026-12-26 (B674)

## Customers (B507, `features/customers`)

- `customers-read.ts` asks and joins pages, `customers.ts` words, `customer-edit.ts` says what Save sends. A refused read is the
  query's answer, the shared `Refused`; every key starts with `CUSTOMERS_KEY`. The list asks `order: "last_job"` on every page (B580)
- Filters (B1002, new look only): the rules and words are `customer-filters.ts` of `@jovi/shared`, the same as the web. `CustomerFilterSheet`
  is one sheet whose content changes (an iPhone can't open a second one over it). A mix is kept in one business, so who sees several keeps none
- The list sends no `businessId`: a row's day, New job and Edit follow the row's own business. `useBusinessTimeZones` in the shell
  reads several zones, each once; never one `useBusinessTimeZone` per row
- `apps/mobile/test/screen.fake.ts` runs the real routes, screens and hooks in vitest on a small stand-in for React and the native parts; a page is
  read as its words and pressed by them

## Team and invites (B480, `features/team`)

- A tech's page (B624, `/team/tech/<id>`): share and notes go with one Save, days off are saved at once. Any screen that shows days off reads
  `useTimeOff` from here; the words and rules load in vitest from `features/time-off`. A day or time picker is `features/picker-field`
- `team.ts` reads and words the page, `invite-flow.ts` holds the sheet's steps and calls, `invite-view.ts` its words. The rules
  both apps share are in `@jovi/shared` (`invite-rules.ts`)
- The join link lives only in the flow's state: never in the view, a query, a route, storage or a log. A new way to send it goes in
  `way()`; a failed resend that may have killed it goes through `end()`
- A refused read (403, `no_business`, 404) is the query's answer, `{ refused: code }`, never its error: TanStack Query keeps the last
  answer through errors, so names and phones would come back
- `/join` reads the last link with `useLinkingURL`; the phone keeps it, so Join a team opens `/join?paste=1`, which never looks at it
- After any change of an invite, invalidate `teamKey(businessId)`. An open sheet keeps the invite it opened: the new list has no such id

## Business settings (B476, `features/business-settings`)

- Me has one row per business the person manages (`business.ts`); the page's rows, values and permissions are there too. Edit pages:
  `edit.ts` says what a field starts with and what Save sends, `use-edit.ts` keeps only what is typed
- One key per read (`read.ts`): Money's settle-up day, the page and the edit pages share `detailsKey`. A 403 or 404 is `Refused`
  (`refusedOf` in `@jovi/shared`), an answer and never an error
- A save with no clear answer may be saved: its fields go again at the next Save, also when the old value is back
- A new default share never changes a tech who has a set share: the words on that page must say so (`tech-share.ts`)
- Job types (B299, B582): one sheet changes, adds and stops offering (`use-job-type-sheet.ts`). The checks and the save are shared with the
  web (`job-type-rules.ts`, `job-type-save.ts` in `@jovi/shared`) and answer codes: a new code needs a `businessSettings.jobType.<code>` word.
  What to ask (B751) is `QuestionFields`, its rules `job-type-questions.ts`, both the same on the web
- `testing/fake-react.ts` runs a hook in a node test with the real TanStack Query cache

## Estimates (B485, `features/estimates`)

- `EstimateCard` on Job and Owner job opens the one page. For who has `job.close`; marking the customer's answer needs `job.view_all`
- The rules and the calls are in `@jovi/shared` (`estimate-rules.ts`, `estimate-writes.ts`), for the web too: change them there
- `estimate-flow.ts` holds what is typed and runs one action at a time. Amounts are only ever the API's: "—" until it is saved
- No queue: a price must not go out hours later. Offline, the text stays and Try again sends the same key
- `usePreventRemove`: to go on, turn it off, then call the event's `repeat()`. `navigation.dispatch(action)` is held up again

## Invoices (B563, `features/invoices`) and `features/priced`

- `InvoiceCard` on Owner job and Past job opens the one page `/invoice/[jobId]`. The card needs `job.close`, the page `job.view_all` too
- Rules and calls are in `@jovi/shared` (`invoice-rules.ts`, `invoice-writes.ts`), for the web too: change them there
- A canceled invoice is `replaced` with `canceledAt`: show `invoiceLook`, never `status`. Cancel and Delete draft are only on the web (B591)
- `features/priced` holds what an estimate and an invoice share: items, tax and note, page states, leave check, `priced.*` words
- `invoice-flow.ts` reads the job again right before a send: who paid at the close must not get a bill that is due
- The PDF link goes straight to the share sheet: never in a query, a route or a log
- `invoices/fake-invoices.ts` is the fake API of the page's tests

## Commands

```bash
npx expo install <package>   # ALWAYS, instead of pnpm add: picks SDK-compatible versions
pnpm --filter @jovi/mobile dev   # loads the root .env; Expo alone reads only apps/mobile/.env
pnpm --filter @jovi/mobile typecheck
pnpm --filter @jovi/mobile test   # vitest, pure TS only: put screen logic in plain .ts files
npx expo-doctor              # diagnose dependency and config issues
```

The phone test (B392, `e2e/close-job.yaml`): a tech logs in and closes a job on an emulator, on PRs into `develop`.
Changed log in, Today's next job or Close? Add the label `phone-test` to your PR. Words come from `en.ts` by key
(`scripts/e2e/phone-words.mjs`); the plain http it needs is only in `scripts/e2e/phone-build.mjs`, never in `app.json`

## Rules

- `ios/` and `android/` are generated. Never edit them. Configure in `app.json` or config plugins
- The iPhone shows its system font, with no font file (B365). On Android Inter is embedded by the
  `expo-font` plugin (`app.json`, files from `@expo-google-fonts/inter`, one per weight of
  `tokens.text`; `src/features/shell/fonts.test.ts`). A new weight needs a new Android file and build
- `metro.config.js` wraps Expo's Metro in Uniwind (B349); `_layout.tsx` imports `@jovi/ui/styles.css`
  first. Uniwind patches Metro, so it must get Expo's copy: never add `metro` to a `package.json`.
  No `babel.config.js`: Expo's preset adds the worklets plugin
- `metro.config.js` gives zod only its English messages, so `z.locales` is not there on the phone (B515).
  `z.compile` and `z.fromJSONSchema` are not there either, and Uniwind gets only the CSS colors of culori
  (`uniwind-colors.js`, B575). The contract's docs (`summary`, `when`, `.describe()`, `buildOpenApi`) are empty
  there too (`smaller-code.js`, B624)
- Also not on the phone (B715): zod's JSON Schema writer, so a schema's own limits (`name.minLength`, `cents.minValue`)
  throw there ("processors.… is not a function"; `["~standard"]` too), and react-native-svg's `SvgXml`, `SvgUri` and filters. `scripts/phone-size-cuts.test.mjs` guards both
- What fills the bundle (B715, 5.83 MB): our screens 1.2 MB, pictures 0.83, react-native 0.7, expo-router 0.6, `@jovi/shared` 0.3.
  Every function costs about 48 bytes on top of its code, and Expo makes one per exported name. So a door that only has
  `export { a, b } from "./file"` lines becomes one loop (`smaller-code.js`, 57 KB less): keep other code, `as` and `*` out of
  big doors
- The app's size has a fixed limit, `bundle-limit.json` (`standards/git/pull-requests.md`). Measure with
  `expo export --clear --source-maps`: without source maps the bundle is 1 MB bigger. Big pictures: WebP
- Reanimated and Worklets are pinned to Expo's versions, and their JS and native versions must match:
  a version change, or the first screen that loads them (none yet: B350's press uses React Native's
  `Animated`), needs a new development build
- Buttons: today's screens import `LegacyButton as Button`; a screen moved to v4 imports `Button`
- Expo Go has only its bundled native modules. A new native library needs a dev build
  (`eas build --profile development`)
- `app.json` is the store app; `app.config.ts` makes the test app "Servlex Dev" of it (own id, name, icons) unless
  `APP_VARIANT` is `store`. See the final config with `npx expo config` (B630)
- Builds: `eas.json` profiles (development, preview, testflight, production) read the EAS environment of the
  same name; how to run them and which accounts they need: `infra/README.md` "App builds"
- The phone's JS engine (Hermes) has only `DateTimeFormat`, `NumberFormat` and `Collator` in `Intl`,
  and no `toSorted` (sort a copy). Tests run with just what it has (`vitest.setup.ts`), and
  `i18n/phone-intl.test.ts` scans the screens, ui and shared. A new language needs a rule in shared's `translator.ts`
- Prefer Expo modules over third-party libraries
- Tokens are stored with `expo-secure-store`, never AsyncStorage (`features/auth/chunked-storage.ts`
  splits a value over several keys, in two places and a pointer to the one in use: a kill while saving leaves the
  old or the new value, B651). A test that saves twice reads through the storage, not by key name
- Signed out, only `app/(auth)` exists; signed in, only `app/(tabs)` (`Stack.Protected` in the root
  layout). Call the API with `api.call(route, input)` from `features/auth` (typed by the contract)
- Server data through TanStack Query hooks (`QueryProvider` from `features/shell` wraps the app);
  turn a failed `api.call` into a throw with `valueOrThrow` and read its code with `codeOf` (both
  from `@jovi/shared`, so a plain .ts query like `me/login-security.ts` takes `api` as an argument
  and stays testable in node)
- Personal data on the device (drafts) goes to `deviceStorage` from `features/auth`, never
  AsyncStorage. Who may do what: `useSignedIn().businesses` (token claim, display only)
- Login logic (the `AuthClient` port, code steps, session store, token claims) is in `@jovi/shared`
  (`src/auth/`), shared with the web; `features/auth` keeps the Supabase adapter and screens
- The phone imports `@supabase/auth-js`, never `@supabase/supabase-js` (250 KB more, B530). Its
  version is the one the web's supabase-js uses: update both together
- Photos go through `features/photos` (shrink by kind: job photo 1600 px, receipt 2400 px; metadata removed, kept by
  attachment id) and wait in the `tech-job` action list (`savePhoto`). Never upload a raw photo.
  The camera and photo list are the `PhotoPicker` port (`photoPickerFor`, expo-image-picker). A
  close photo is kept at pick and listed only at close (`close-order.ts`), so its close goes after it.
  A file uri read back from storage is PUT or deleted only when it comes from `device.keptUri(name)`
- Work saved on the phone (`tech-job/close-outbox.ts`) is read entry by entry: one this build can't read is kept aside as it
  was, never sent and never logged, and Today says so (B573). Every change of the list or of that count gives a new
  `snapshot()`, or screens don't draw again. Every saved move,
  photo and close has the list owner's id as `techId`, put in by the list itself, so one of a job that went to someone else is
  refused (B572, B577). Closes of one job go newest first. `tidyPhotos` deletes kept photos no entry names, at start and
  sign out (B578)
- A native module added after the last build loads lazily (`requireOptionalNativeModule`, then
  `require` inside a function, as `photos/expo-photo-device.ts` and
  `tech-job/hooks/phone-location.ts`): an older build has none, and a feature door must stay
  loadable in vitest
- A plain `.ts` file (tested in node) may use another feature only through a door with no
  screens: a door that exports a screen pulls in React Native, which vitest can't load. Shared
  New job and Edit job helpers live in `features/job-time` for this (B273)
- Location is off for everyone (`IS_LOCATION_ON` in `tech-job/status-point.ts`, B801): nothing asks for it or reads it
- Push goes through the `PushDevice` port in `features/notifications` (`expo-push-device.ts`,
  expo-notifications and expo-device; `fake-push-device.ts` in tests). Only the explainer asks
  the phone (F17); `usePushSignUp` in the tabs layout saves the token, kept in memory only and
  never logged. `followSignedInRun` removes it in an `onBeforeSignOut` step (it needs the session;
  3 s cap), also stops delivery on the phone (`stopDelivery`, on again at the next token read,
  B388), and forgets it when the session ends. A 401 or a session that ends by itself runs no
  before step (B359): `sessionEnded` then stops delivery on the phone; the server sends nothing
  to a token whose session is gone. At app open "signed out" can also be no network, so it stops only
  when `hasSavedSession()` says no (B512). `signUp` does nothing with nobody signed in (B495)
- An answer from a push button (Accept, Can't) waits in memory (`tech-job/offer-press.ts`) and never
  in a route param: a link must not accept a job. It is sent only in front, within 30 s, by the
  person the push was for (`notifications/offer-press.ts`, B361). A 403 to an answer, also from the
  screen's buttons, or to the offer's own read, refreshes the session and sends it once more, by
  the same rules (B395). So does a 404 when the token lists other businesses but not the offer's (B513)
- A tapped push opens what its inbox row opens (`openTarget` in `notifications/inbox.ts`: add a new
  category there once). It waits until its person is signed in, the app is in front and `index` has
  sent them to Today. `showInFront` hides another person's push while the app is open (B389)
- Files leave the phone through `shareDeviceNow()` from `features/shell`: `writeFile` for a base64
  answer, `downloadFile` for a signed link (never logged, stored or put in a route). Month detail
  exports up to `EXPORT_INSTANT_MAX_JOBS` listed jobs at once and queues more (B302).
  Ask for the device at the press, before the API call: it is bound to that person. The file goes 5 minutes
  after the sheet closes, when the person leaves, and at app start (B489)
- New job (B379, B858): the parts may be filled in any order. `NewJobForm` puts one file per part in place and knows no route, business
  list or role. The rules are in `form.ts`, `when.ts`, `who.ts` and shared's `new-job.ts`, `new-job-customer.ts` and `new-job-who.ts` (the web
  uses them too). `missingPart` names what the main button asks for next. Read who gets it from `settledDraft`, never from the draft: with one
  tech or none the choice is made with no press. Another field: in `MorePart`, and in shared's `hasMoreValue` and `hasMoreProblem`
- Not finished on Today (B858) is `UnfinishedJobs` from this feature: Finish later keeps a draft, `/new-job?draftId=` opens it again
- Add a job (B436, `own-job.ts`, `own-job-send.ts`): a tech's form for a business they work for, with New job's rows. It never calls
  `lookupCustomer`, `getBoard` or `getFreeTechs`: the tech must not learn that the business knows the customer. A change after a send
  with no answer gets a new id and undoes the first job first (`renewed`, `sent`); change its draft only through `edit`
- New job for later (B567): `free-at.ts` asks who is free then and which answer counts; `who.ts` words it from `WhoView.later`.
  Take a view for the button or the send from `useFreeAt().addTo`, never from the query: an old time's answer must not count
- New job drafts (B489, `new-job/draft-store.ts`): an index names them, as the secure store can't list keys.
  `followDrafts` wipes them at sign out, when someone else signs in, after 24 h and with a deleted account. A
  401 keeps the draft for the same person. The root layout imports the feature so the wipes exist at app start
- Tax on top (B720): the Tax field of New job, Close and a new estimate starts with the job's own rate, else the saved one
  (`savedRateOptions` in `features/priced`). `null` in the form means "not touched"; `""` means "no tax". Amounts from the API
  are the price; `taxCents` comes on top, so what the customer paid is the two together
- A test that needs a whole screen or its hooks draws it with `src/testing/fake-screen.ts` (stand-ins for React, `@jovi/ui`, React Native and
  TanStack Query; see `new-job/own-job.test.ts`). It has no layout: look at the page in Storybook too
- The app has no `@types/node`: a test that needs `node:` code types it and loads it with
  `process.getBuiltinModule` (see `photos/fake-photo-device.ts`)
- `features/brand`: `AppLogo`, `Mascot` (`pose`, `size`), `MascotWithApp` (Welcome) and `MascotPeek` (wraps the one card that needs a look). Only
  this folder names his pictures; one per screen, never beside amounts, errors or a delete. New pose: `scripts/brand-mascot.mjs`
- Help (B328, `features/help`): logic in `help.ts`, shared rules and steps in `@jovi/shared` (`help.ts`,
  `feedback-steps.ts`). No `EXPO_PUBLIC_SUPPORT_EMAIL` in the build, no Email us. A new question is one line in
  `helpQuestions` and its words in each app
- Delete my account (B324, `features/me`): the shell's `accountWipe` marks the phone before the
  delete is sent and wipes only once the account is known to be gone. A feature that keeps a
  person's work on the phone adds its wipe with `onAccountWipe(` at module load, or it stays behind
