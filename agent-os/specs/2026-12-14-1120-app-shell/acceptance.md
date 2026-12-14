# Acceptance: App shell and phone login (B11)

Source: `../2026-12-13-0840-login/acceptance.md` section "Phone and SMS code screens (B11)"
(approved by Edan 2026-12-13), the four tabs in `standards/mobile/features.md`, and the API
contract rules in `standards/api/http-contract.md`. The app has no component test runner
(vitest, pure TS), so each line tests the feature logic the screen calls: `features/auth/login.test.ts`,
`features/auth/session.test.ts`, `packages/shared/src/contract/client.test.ts`.

## Phone and SMS code (login spec, B11)

- [ ] Given the app config flag `passwordLogin` is off (the default until B44), when Welcome shows, then only "Continue with phone" is shown (the flag only hides the button; the API decides)
- [ ] Given a valid US number, when the person asks for a code, then a 6-digit code is sent and the code screen opens
- [ ] Given a number that is not a valid US number, when the person asks for a code, then Phone number shows an inline error and no code is sent
- [ ] Given sending a code fails, when the person asks for one, then Phone number shows a retry message and stays open
- [ ] Given a code screen, when the 6th digit is typed, then the app logs in without a button tap
- [ ] Given a wrong code, when it is sent, then the boxes show an error
- [ ] Given a code sent less than 30 s ago, when the person looks at resend, then it shows the time left

## Shell

- [ ] Given no saved session, when the app opens, then the person sees Welcome
- [ ] Given a saved session, when the app opens, then the person sees the tabs Today, Jobs, Money and Me, the same for owner and tech
- [ ] Given a signed-in person, when they tap Sign out in Me, then the session ends and Welcome shows

## API client

- [ ] Given a route with path params and a query, when it is called, then the URL is the base URL plus the path with the params filled in and the query
- [ ] Given a signed-in person, when a route is called, then the request carries `Authorization: Bearer <access token>`
- [ ] Given an idempotent route, when it is called, then the request carries an `Idempotency-Key` UUID, the same one when the caller retries with it
- [ ] Given a body the route's schema refuses, when it is called, then no request is sent and the answer is `validation_failed`
- [ ] Given the API answers with the error body, when the client reads it, then it returns that code and message as a value, not a throw
- [ ] Given the API answers 401, when the client reads it, then the app signs the person out
- [ ] Given no API URL in config, when a route is called, then no request is sent and the answer is `service_unavailable`
- [ ] Given a network failure, when a route is called, then the answer is `service_unavailable`
- [ ] Given an answer that does not match the route's response schema, when the client reads it, then it returns `internal_error`
