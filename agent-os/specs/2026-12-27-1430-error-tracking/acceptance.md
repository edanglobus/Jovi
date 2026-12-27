# Acceptance: error tracking with Sentry (B860)

Each line becomes one test with the same words. Tests are written before code.

## What may leave (shared)

- [x] R1. Given a report with a user, a request, cookies, breadcrumbs, extra, a server name and variables of a step, when it is cleaned, then none of them is in it, and the error's name, message, steps, environment and release are
- [x] R2. Given a message with an email, a phone, a link or a long code, when it is cleaned, then each is a placeholder
- [x] R3. Given a message that quotes a customer's data, when it is cleaned, then the quote is `*`; a quoted field name stays
- [x] R4. Given a step in a page address with a token after `?`, `#` or in the path, when it is cleaned, then only the origin is left; a script keeps its path without what follows `?`
- [x] R5. Given tags, when they are cleaned, then only the known names with a code-like value stay
- [x] R6. Given no network, a stopped request, `ResizeObserver` or a page file that is gone, when asked, then it is noise; any other error is not
- [x] R7. Given the same error again within 5 minutes, then it is not sent; after 5 minutes it is; another error is sent at once
- [x] R8. Given more different errors than the limit in an hour, then the rest is not sent until the hour is over

## API

- [x] A1. Given no `SENTRY_DSN`, when an error is captured, then nothing is sent
- [x] A2. Given a `SENTRY_DSN`, when an unexpected error is captured, then one report goes to the DSN's host with the environment, `app` = `api`, `requestId` and `route`
- [x] A3. Given an error whose message holds a name in quotes, an email and a phone, when it is sent, then the bytes on the wire hold none of them
- [x] A4. Given Sentry is down or refuses, when an error is captured, then nothing is thrown and the log says it was not sent
- [x] A5. Given an open report, when flushed, then it waits for it, and at most 2 seconds
- [x] A6. Given a thrown text or object, when it is sent, then its content is not in the report
- [x] A7. Given a `SENTRY_DSN`, when GET /config.json, then it holds `EXPO_PUBLIC_SENTRY_DSN` and the page's `connect-src` allows the DSN's origin; without one, neither
- [x] A8. Given a `SENTRY_DSN`, when the start is logged, then it says error tracking is on and never the value (`platform/config.test.ts`, the log summary)

## Web

- [x] W1. Given no DSN, when the web starts, then Sentry's code is never loaded and an error is dropped
- [x] W2. Given a DSN, when an uncaught error or an unhandled promise happens, then one cleaned report goes out with `app` = `web`
- [x] W3. Given an error before Sentry's code has loaded, then it is sent once it has
- [x] W4. Given a failed query or save, when it is an answer of the API, then it is not reported; when it is anything else, it is
- [x] W5. Given Sentry's code can't load, then the app goes on and nothing is thrown
- [x] W6. Given the web build, then Sentry is not in the first load

## Phone

- [x] P1. Given no DSN, when the app starts, then Sentry is not started
- [x] P2. Given a DSN, when the app starts, then Sentry starts with the environment and with breadcrumbs, screenshots, network capture, tracing, sessions and personal data off
- [x] P3. Given a screen crashes, when the error page shows, then the error is reported once
- [x] P4. Given a failed query, when it is an answer of the API, then it is not reported; when it is anything else, it is
- [x] P5. Given Sentry throws, when it starts or an error is reported, then the app goes on
- [x] P6. Given `eas.json`, then every build goes on when the upload to Sentry fails

## Privacy

- [x] L1. Given the API's Sentry adapter, then the Privacy Policy names Sentry, and its date is the day of the change (`legal.dom.test.tsx`, "every vendor adapter" and the date)

## Out of scope

- The places on the phone that only say "reporting waits on Sentry" (B861)
- An answer that does not match the contract (B861)
- Google's log alerts, Grafana, tracing, replay, prod's DSN
