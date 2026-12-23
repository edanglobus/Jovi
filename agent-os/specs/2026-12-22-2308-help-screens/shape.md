# Shape: Help screens, phone and web (B328)

Phone Me > Help and web Settings > Help: common questions, Email us, Send feedback, version, and the
Terms and Privacy links once those pages exist. No new route, contract, table or permission.

Sources: backlog B328, roadmap V0 "Release basics" (Edan 2026-12-22), B327 (`../2026-12-22-0500-feedback/`).
Pictures: `design/v4/v0-release/phone-help.png` (294:635), `web-help.png` (308:2541).

## Call (exists)

`sendFeedback`: `POST /v1/businesses/{businessId}/feedback`, any member, one Idempotency-Key per message.
`screen` is `me/help` or `settings/help`. 429 after 5 an hour per person or 30 a day per business; the
client does not see `Retry-After`, so the words say "later", not a time.

## Common questions

Shown by action (display only): with the action in at least one of their businesses. The estimate
question is on the web only: B333 made Send by email real there, and the phone has no estimate screens yet
(B485 adds it there).

| Key        | Needs               | Where | Question                                                                                 |
| ---------- | ------------------- | ----- | ---------------------------------------------------------------------------------------- |
| `invite`   | `team.manage`       | both  | How do I invite a tech?                                                                  |
| `split`    | none                | both  | How is the money split worked out?                                                       |
| `settle`   | `settlement.manage` | both  | How do I settle up with a tech?                                                          |
| `estimate` | `job.close`         | web   | How do I send an estimate?                                                               |
| `export`   | `export.run`        | web   | How do I export my jobs to Excel?                                                        |
| `offline`  | none                | both  | Phone: Can I close a job without internet? Web: Can a tech close a job without internet? |

Answers, checked against the code on 2026-12-22 (source in brackets):

- **invite**, phone: "Go to Me and tap Invite a tech. Add their name and mobile number, then share the
  link. It works for 7 days, only for that number." Web: "Go to Team and press Invite a tech. Add their
  name and phone number, then send them the join link. It works for 7 days, only for that number."
  [`invite-tech.ts`, `team.link.body`; 7 comes from `INVITE_DAYS`]
- **split**: "Parts are paid back first, to whoever paid for them. The rest is split by the tech's percent.
  A percent set on the job counts first, then the job type's, then the tech's own, then the business
  default." [`ledger/domain/split.ts`: `splitPartLines`, `pickSplitPercent`]
- **settle**, phone: "Pay or collect the money first, outside the app. Then go to Money, tap the tech's name
  and tap Close week. Their balance starts again at $0." Web: "... Then go to Money, press Settle up next to
  the tech and confirm. ..." [`TechBalanceScreen`, `money.settle.*`]
- **estimate**: "Open the job and press Create estimate. Add the items, save the draft and press Send by email. The
  customer gets a link to approve or decline, and we tell you their answer." [`EstimateCard`, `EstimateScreen`, B333]
- **export**: "Go to Insights, pick a month and press Export to Excel. A big file takes longer: we tell you in
  Notifications when it's ready." [`use-export.ts`, B303]
- **offline**, phone: "Yes, if the job is already open on your phone. Close it as usual: it's saved on your phone and
  sends when you're back online with the app open." Web: the same about "their phone".
  [`close-order.ts`, `useOutboxRounds`: rounds run only while the app is open]

## Contact and feedback

- **Support address**: from config, never in code. New public value `EXPO_PUBLIC_SUPPORT_EMAIL` (optional email)
  in `app-config.ts`. Web: `webPublicConfig` fills it from the API's `SUPPORT_EMAIL`, so one setting drives both.
  Phone: the EAS value of the same name, set by hand. Dev has `support@servlex.app` (PR 725)
- **Without it**: no Email us button and no address (nobody would read the email). Send feedback stays: the API
  saves it
- **No answer time**: the pictures say "We answer within one business day." It is not shown: a promise Edan has
  not made
- **Email us** opens `mailto:`. The address is also shown as text, as a computer or phone may have no mail app
- **Send feedback**: web, the pictured form. Phone: the picture has only the button, so it opens the web's form (label,
  "Tell us what to fix or add...", Send) in the same card. Its button has no arrow icon: it opens in place, and
  with the arrow the words wrap on a 390 px phone
- **Business**: the first by id the person belongs to; on the web the shown one (`viewAllBusiness`). None (phone):
  no Send feedback
- **Text**: `\r\n` becomes `\n` and other control characters are dropped (a paste would get a 400), then trimmed. Over
  `feedbackLimits.textMaxChars`: an error under the field and nothing is sent; the text is never cut
- **Key**: kept while the text is the same (Try again after a lost answer makes one row), new when it changes or
  after a sent one. Kept after a 4xx or 5xx too: a refusal rolls back the key claim (`idempotency.ts`), so it is
  never replayed, and a 5xx may come after the row was saved
- **After sending**: the field empties, "Thanks. We got your feedback." With an address: "Need an answer? Email us.",
  as feedback carries no reply address (#624). A failure keeps the text. Leaving the page drops it: nothing is
  stored on the device
- **No answer** (offline, or the answer is lost): "We couldn't check that it was sent. Try again." The app can't
  know which it was, so it never says nothing was sent. Send again uses the same key: the API answers a repeat with
  the first answer and counts it once (`send-feedback.ts`). A 2xx answer we can't read says the same. Nothing waits
  to be sent later

## Version

- Phone: `1.0.0 (42)` from `expo-application` (already in every build through `expo-notifications`; now a direct
  package, loaded lazily). No build number: `1.0.0`. Module missing: the `app.json` version
- Web: `1.0.0 (a1b2c3d)`: the version of `apps/web/package.json` (set to 1.0.0, as `app.json`) and the short commit
  the image was built from. Baked by Vite `define` (`__BUILD_COMMIT__`, `src/build-info.ts`) from `JOVI_BUILD_ONLY_COMMIT`, a build arg in the
  `Dockerfile` passed by `deploy.yml`: a fact of the build, not a setting. Empty (local): `1.0.0`. An image
  is reused while its code is the same, so this is the commit that first built that code, on purpose
- Sent as `1.0.0+42`; device: phone "iPhone 15, iOS 18.2" (`expo-device`), web the user agent without
  "Mozilla/5.0 ". Both cleaned and cut to their limits; empty reads "unknown"

## Terms and Privacy

`LEGAL_PAGES = { areLive: false, terms: "/terms", privacy: "/privacy" }` in `@jovi/shared`. While false, no row and no
gap on either app. **B325 turns it on** in the PR that serves the pages. The phone opens them on
`EXPO_PUBLIC_API_URL` (same origin as the web, ADR 0021).

## Decisions (autopilot, small and reversible)

- An answer opens under its question (chevron turns); one screen, no page per answer
- The web page keeps the Settings title and tabs of B324 (Help is the third tab), not a title of its own
- A tech on the phone sees two questions (split, offline). The web is owners only today (`AuthGate`); when techs get in
  (B423) the same list by action fits them

## Code

- `packages/shared/src/help.ts` (`helpQuestions(app, businesses)`, `LEGAL_PAGES`, `versionText`, `versionToSend`,
  `cleanDevice`) and `feedback-steps.ts` (`createFeedbackSteps`, like `createMyDataSteps`)
- `packages/ui`, both doors: `DisclosureRow` (question, answer; `aria-expanded`), icons `message` and `arrow-up-right`; web
  `Textarea`; phone `Input` tall when `multiline`. Stories. PR 710 also changes the web door: new files plus door lines only
- `apps/web/src/features/settings`: `help.ts`, `hooks/use-feedback.ts`, `components/`, `pages/help-page.tsx`, one line in
  `settings-tabs.ts`; route `/settings/help`
- `apps/mobile/src/features/help` (new): `HelpScreen`, `hooks/`, `app-version.ts`; route `/help`; Help row in `me-links.ts`

## Touches

`packages/shared/src` (help, feedback-steps, config), `packages/ui/src`, `packages/ui/visual`, `apps/web/src/features/settings`,
`apps/web/src/routes`, `apps/web/src/router.ts`, `apps/web/src/i18n`, `apps/web/vite.config.ts`, `apps/web/package.json`,
`apps/mobile/src/features/help`, `apps/mobile/src/features/me`, `apps/mobile/src/app`, `apps/mobile/src/i18n`,
`apps/mobile/src/config.ts`, `apps/mobile/package.json`, `pnpm-lock.yaml`, `apps/api/src/platform/config.ts`,
`apps/api/Dockerfile`, `.github/workflows/deploy.yml`, `.env.example`, `infra/README.md`. No table.
