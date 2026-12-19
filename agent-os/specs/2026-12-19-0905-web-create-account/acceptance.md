# Acceptance: Web Create account, email code, then business setup step 1 (B275)

Source: backlog row B275, product-spec F18 and 8.6, ADR 0020 points 6 and 7, V0 acceptance F18,
spec `2026-12-15-0510-login-without-sms` (B130/B132, approved by Edan on issue 210), web log in
spec `2026-12-19-0730-web-password-login` (B134), designs `auth-create-account-default.png`
(211:10524), phone L.4 Email code (210:8767) and web Setup step 1 (154:9129).

## Links

- [ ] Given no one signed in, when the log in page shows, then it has "New here? Create an account", which opens the create account page
- [ ] Given the create account page, when "Have an account? Log in" is pressed, then the log in page shows
- [ ] Given someone signed in with a business, when they open the create account path, then they go to the web home

## Create account form

- [ ] Given no one signed in, when the create account page shows, then it has "Create your account", the subtitle, "Your name", "Email", "Phone (optional)" with its helper, "Password" with "At least 10 characters." and "Email me a code", and no "Stay logged in" box
- [ ] Given an empty name, an empty or bad email, a bad phone and a 9-character password, when "Email me a code" is pressed, then each field shows its line at once and no API call is made
- [ ] Given a password over 128 characters, when "Email me a code" is pressed, then the password line says so and no API call is made
- [ ] Given good fields with the phone left empty, when "Email me a code" is pressed, then `POST /auth/sign-up/codes` gets the email and the code step shows, the same for a new and a known address
- [ ] Given the API answers `resend_too_soon`, `rate_limited` or 503, when a code is asked, then the matching line shows and the form stays with every field kept
- [ ] Given a code is being asked, when "Email me a code" is pressed again, then no second call is made

## Code step

- [ ] Given the code step, when it shows, then it has "Enter the code", "Sent to <email> · Edit", 6 code boxes and "Create account"
- [ ] Given a code was sent less than 30 s ago, when the code step shows, then resend shows the time left; after 30 s, "Resend code" asks `POST /auth/sign-up/codes` again
- [ ] Given fewer than 6 digits, when "Create account" is pressed, then a line asks for the code and no API call is made
- [ ] Given the right code, when "Create account" is pressed, then `POST /auth/sign-up` gets the email (trimmed, lower case), code, password, name and the E.164 phone (no phone key when it was empty), and the answered session is kept in the tab only
- [ ] Given the API answers `code_invalid`, when it shows, then the code boxes show the error and empty
- [ ] Given the API answers `password_rejected`, when it shows, then the form shows again with the password line (too short, too long or leaked) and the other fields kept
- [ ] Given the API answers `rate_limited`, 503, or the network fails, or the session can't be kept, when "Create account" is pressed, then the matching line shows and nobody is signed in
- [ ] Given the code step, when "Edit" is pressed, then the form shows with every field kept

## Setup page

- [ ] Given a signed-in person whose token holds no business, when any web path opens, then the setup step 1 page shows and no owner page
- [ ] Given a signed-in person removed from every business (a readable token with no business), when the web opens, then the setup page shows: anyone may make a business, the API decides
- [ ] Given a signed-in person in a business without `job.view_all`, when the web opens, then "use the phone app" shows (as B97)
- [ ] Given the setup page, when it shows, then it has the logo, "Tell us about your business", the subtitle, "Business name", "Business phone" and "Continue", and no service area field
- [ ] Given an empty business name, a name over 80 characters or a bad or empty business phone, when "Continue" is pressed, then the lines show and no API call is made
- [ ] Given good fields, when "Continue" is pressed, then `POST /v1/businesses` gets a uuid id, the name, the browser's time zone, trade pack `locksmith` and no other choice, then the session is refreshed, then `PATCH /v1/businesses/{id}` gets the phone, and then the web home shows
- [ ] Given good fields, when "Continue" is pressed, then `POST /v1/businesses` sends `defaultTechPercent` 35, the default tech split (product-spec F18)
- [ ] Given the browser gives no named time zone, when "Continue" is pressed, then the retry line shows and no API call is made
- [ ] Given `POST /v1/businesses` answers `business_limit_reached`, when it shows, then a line says the account already has the most businesses
- [ ] Given `POST /v1/businesses` answers 503, a 400 or the network fails, or the refresh fails, when "Continue" is pressed, then the retry line shows and the page stays
- [ ] Given the business was made but `PATCH` failed, when "Continue" is pressed again, then `POST /v1/businesses` is sent with the same id and the phone is sent again
- [ ] Given the business was made but `PATCH` failed, when the token already holds the business, then the setup page stays, and "Continue" again sends the same id and the phone, then the web home shows
- [ ] Given a remembered session whose refresh failed after the business was made, when a later timed refresh puts the business in the token, then the setup page stays, and "Continue" again saves the phone, then the web home shows
- [ ] Given a setup is being saved, when "Continue" is pressed again, then no second call is made

## Text and styles

- [ ] Given the create account, code and setup pages, then every word comes from `t()` and every color from a `tokens.css` variable

## Permissions

- Sign up routes are public and guarded by the API's limits (B132). `createBusiness` is signed
  in and makes the caller the owner; `updateBusinessDetails` needs `business.manage`, which the
  new owner has after the refresh. The web decides no permission: owner or setup or "use the
  phone app" is display only from the token, the API checks every call
- Business A vs B: the setup only writes the business it made; `PATCH` to another business's id
  answers 404 (existing API tests)

## Out of scope

- Setup step 2 (job types and price ranges) and step 3 (invite first technician, SMS era): new
  rows / blocked on B38 and a web design
- Service area field (no place to save it; product question)
- Username at sign up (added later in Me, product-spec F18); Privacy, Terms, Help links
- Any API or contract change
- Empty web home with one action, "Create your first job" (product-spec F18): new backlog row
