# Shape: Web Create account, email code, then business setup step 1 (B275)

## Scope

B134 (#459) left "New here? Create an account" off the web log in. ADR 0020 and product-spec F18
and 8.6: an owner signs up with email + password, the email proven by a 6-digit emailed code,
then sets up the business. Approved designs:
`design/web/new-team-actions-job-money-insights-and-log-in-web/auth-create-account-default.png`
(Figma `211:10524`; README: "Then the same 6-digit email code step as the phone app, and the
business setup steps"), the phone's L.4 Email code
(`design/mobile/new-log-in-without-phone-code/log-in-email-code-default.png`) and web Setup step 1
(`design/web/new-business-setup-team-and-roles/setup-business-details-step-1.png`, Figma `154:9129`).

1. **Links**: the log in page shows "New here? Create an account" (in the 211:10481 design, hidden
   by B134); the create account page shows "Have an account? Log in"
2. **Create account page** (`/create-account`, public like `/log-in`), web auth card: "Create
   your account", "Use the email you check most. Codes go there.", fields "Your name" (`name`),
   "Email" (`email`), "Phone (optional)" with "For your team to call you. Not used to log in."
   (`tel`), "Password" (`new-password`) with "At least 10 characters.", button "Email me a code".
   Checks and the call are the shared `askSignUpCode` and `checkSignUpForm` (B132); every field
   problem shows at once, inline, and no call is made
3. **Code step** (same card, L.4 words): "Enter the code", "Sent to {email} · Edit", the 6
   `CodeBoxes`, "Didn't get it? Check spam, or resend in 0:24" (`secondsUntilResend`, 30 s), then
   "Resend code"; button "Create account". Sends through the shared `finishSignUp` with
   `signUpDetails(form)`. "Edit" goes back to the form with every field kept
4. **Session**: the answered session is adopted tab only (`adoptSession` without `remember`;
   the design has no "Stay logged in" box). Fail closed as B134
5. **Setup page**: a signed-in person whose token holds no business gets the setup page at any
   path (new `WebPage` `"set_up"`, before `use_phone_app`). A person in a business without
   `job.view_all` still gets "use the phone app". New feature folder
   `apps/web/src/features/setup` (pages, hook, plain `.ts` steps, `index.ts`)
6. **Setup step 1** (design 154:9129): logo, "Tell us about your business", subtitle, "Business
   name" (1 to 80), "Business phone" (US phone, `toUsPhone`), "Continue". On Continue:
   `createBusiness` (`POST /v1/businesses`) with an id made once per page visit, the name, the
   browser's IANA time zone, trade pack `locksmith` (the only key) and the default tech percent;
   then the session refresh (the summary of `createBusiness` asks for it, so the token holds the
   business); then `updateBusinessDetails` (`PATCH /v1/businesses/{id}`) with the phone. Only
   after all three does the gate move to the web home. A failure keeps the step with its line;
   Continue again re-sends with the same id (`createBusiness` answers the saved business)
7. **Text** in `src/i18n/en.ts` through `t()`; styles from `tokens.css` variables only

## Decisions (small, reversible, autopilot)

- **No API change.** `sendSignUpCode`, `signUp`, `createBusiness` and `updateBusinessDetails`
  exist. A phone on `createBusiness` would save one call, but two calls work and are retry safe
- **Sign up is by email only.** The row says "email or username"; the design, product-spec F18
  ("a username can be added later in Me") and the `signUp` contract take an email. Log in
  accepts either (B134)
- **Reuse**: shared `checkSignUpForm`, `askSignUpCode`, `signUpDetails`, `finishSignUp`,
  `secondsUntilResend`; web `AuthCard`, `CodeBoxes`, `TextField` style of B134, the web adopter
- **Refresh**: the web adapter gains `refreshSession()` (supabase-js `refreshSession` for a tab
  session). The setup hook holds the setup page from the first Continue until the phone is saved
  or the page closes, through failed tries, so a refreshed token (now or a later timed one) does
  not jump to home half done
- **Time zone**: the browser's `Intl` zone, checked with `isTimeZone`. Not a named zone: no
  guessed default, the step shows the retry line (very rare; the pilot is US browsers). Changing
  the zone later is business settings (B113)
- **Id**: `crypto.randomUUID()` like the web API client's `newId` (the contract takes any uuid)
- **Subtitle words**: design says "Step 1 of 3 · used on texts and receipts your customers get".
  V0 sends email, not texts (ADR 0020), and steps 2 and 3 are not built here, so the page says
  "Used on emails and receipts your customers get." until step 2 lands (then "Step 1 of 2" or
  "of 3", by what is built)
- **Service area is not shown**: no API field or table column holds it; a field that saves
  nothing would mislead. Product question below
- **Business phone required**: the design does not mark it optional (the create account design
  marks its optional phone)

## Routes

None new. Uses `POST /auth/sign-up/codes`, `POST /auth/sign-up` (public, B132),
`POST /v1/businesses` (signed in, B07) and `PATCH /v1/businesses/{businessId}`
(`business.manage`, B113).

## Out of scope

- Setup step 2, job types and price ranges (design 154:9180): new row. The trade pack's job types
  are loaded by `createBusiness`, so the owner has ready job types now (V0 F18)
- Setup step 3, invite first technician (design 154:9513): drawn as an SMS invite by phone. ADR
  0020 point 7 sends invites from the owner's phone share sheet, and the invite flow B38 is
  blocked on B130 join proof. Not on the web until a design and B38 exist
- Service area on step 1: needs a place to save it (API and DB). Product question for Edan
- Privacy, Terms and Help links (as B134); "Stay logged in" on sign up (not in the design)
- Phone app business setup (the phone has no setup screens yet)
