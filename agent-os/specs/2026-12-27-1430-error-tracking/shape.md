# Shape: error tracking with Sentry (B860)

Errors of the API, the web and the phone app land in one list that emails Edan about new ones. ADR 0005 planned it.
No route, no table, no permission. Free plan only: 1 user, 5,000 errors a month, kept 30 days (sentry.io/pricing, 2026-12-27).

## Where it is on

Only a DSN turns it on (`SENTRY_DSN`, `EXPO_PUBLIC_SENTRY_DSN`), never the environment's name. Not set (a developer's
computer, CI, tests): nothing is loaded or sent. Dev has it because the pilot runs there; prod gets its own value later.
Each error has `environment` = `APP_ENV`.

**One Sentry project** for the three apps, with the tag `app` = `api`, `web` or `phone`: one DSN to copy, one list,
one alert, and the free quota is per account anyway. A DSN is public by design (it ships in the web and the phone app) and can only send errors in.
It still stays out of git: the repo is public and a stranger could fill the quota.

| App   | Where the DSN is                                    | Sentry package                                                 |
| ----- | --------------------------------------------------- | -------------------------------------------------------------- |
| API   | Secret Manager `sentry-dsn` -> `SENTRY_DSN`         | `@sentry/core` only: no hooks into http, database or console   |
| Web   | `/config.json`, which the API fills from its own    | `@sentry/browser`, loaded after the app, not in the first load |
| Phone | EAS environment `preview`: `EXPO_PUBLIC_SENTRY_DSN` | `@sentry/react-native`, also catches crashes of iOS itself     |

## What may leave

`packages/shared/src/error-report.ts`, pure and used by all three as the last step before sending. It **builds a new report from a list
of allowed fields**, so a field a later Sentry version adds does not leave by itself.

- Kept: error name, cleaned message, file, function and line of each step, time, environment, release (web and phone), OS, device model, app version,
  and the tags `app`, `requestId`, `route` (the pattern, `/e/:token`), `kind`, `code`, `alert`, `reason`, `businessId`, `userId`, `jobId`,
  `queueItemId`, `eventId`, `eventName`, `step`
- Never: customer names, phones, emails, addresses, request bodies, URLs, cookies, IP, typed text, screen pictures, console lines, clicks
- Message: links, emails, phones and long codes become `[link]`, `[email]`, `[phone]`, `[path]`, `[number]`, `[id]`. A name or a street
  without quotes looks like any other word, so our own errors must not hold one (none does today). Quoted text stays only when it looks like a field name
  (`reading 'total'`), as `safe-error.ts` does. A broken JSON answer quotes a customer's data: that is the case it is for
- A tag whose value has a space or another odd character is dropped
- A stack repeats the message, and its lines can pass for steps: a step that is in the message, or does not look like code, is dropped
- A page address in a stack loses all but its origin: `/join#t=...` holds a token

A crash of iOS itself is sent by Sentry's iOS part and does not pass this step: it has the words iOS gives it, and the Privacy Policy says so. So everything it could add is off: breadcrumbs,
screenshots, view hierarchy, network capture, tracing, replay, sessions.

## What is worth a report

- API: what already goes through `ErrorReporter` (unexpected 5xx, failed background work, email alerts, a crash of the process)
- Web: uncaught errors, unhandled promises, a page React could not draw, a failed query or save that is not an answer of the API
- Phone: the same, through the root `ErrorBoundary` and Sentry's own handlers
- Not: no network, a stopped request, `ResizeObserver` noise, a page file gone after a deploy, browser extensions, an answer of the API
  with an error code (the API reports its own 5xx)
- **Limit**: the same error once in 5 minutes and at most 100 an hour per running API, 20 an hour per open web page or phone app. One loop or a lost
  database can't use up the month. The API's log has every one

## It must never hurt the app

Every call is wrapped: a failure inside Sentry is swallowed there (a log line in the API). The process crash waits for sending 2 seconds at most, then exits as today.

## Readable stacks

- API: names are kept in the bundle, one file. Web: source maps are built and served beside the scripts. The repo is public, so they show nothing new, and
  Sentry reads them by itself. Browsers load them only with developer tools open
- Phone: `getSentryExpoConfig` in Metro and Sentry's Expo plugin upload the maps during the EAS build with the EAS secret `SENTRY_AUTH_TOKEN`. `SENTRY_ALLOW_FAILURE`
  is on in `eas.json`: without a token, or with Sentry down, the build still passes and only the stacks are less readable.
  Android has no such switch, so it uploads nothing (nobody uses it yet)

## Costs to know

- The phone's JS grows by about 1.3 MB (20%), after Sentry's own cuts for native apps. `bundle-limit.json` goes up. Cutting more by hand saves 0.5 MB but breaks silently on a
  Sentry update. `@sentry/core` alone would be small, but gives no iOS crashes and no readable stacks
- It needs a new iPhone build (native code)

## Privacy

The Privacy Policy names Sentry, says what it gets and that it keeps it 30 days, and its date changes. When the app goes to the App Store, its privacy form needs
"Crash data", not linked to the person for the phone.

## Defaults we chose

- `userId` and `businessId` go only from the API (random ids, which only our database can turn into a person). The web and the phone send none
- No tracing, replay, logs or profiling: each has its own quota or data
- US data region, like the rest

## Touches

`packages/shared` (config, error-report, legal), `apps/api` (`integrations/error-tracking`, `platform/config`, `platform/monitoring`, `platform/http/web-host`, `server.ts`,
billing's cost list), `apps/web` (`features/error-tracking`, `main.tsx`, `query-client.ts`, `vite.config.ts`, privacy text), `apps/mobile`
(`features/error-tracking`, root layout, `QueryProvider`, Metro, `app.json`, `eas.json`), `infra`. Tables: none.
