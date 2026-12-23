# Acceptance: load each web section on its own

Each line becomes one test with the same words. Tests are written before code.

## Sections (`apps/web/src/router.test.ts`)

- [x] Given each section route (`/`, `/calendar`, `/jobs`, `/jobs/$jobId/estimate`, `/customers`, `/money`, `/insights`, `/insights/compare`, `/insights/history`, `/team`, `/settings`, `/settings/account`, `/settings/help`, `/setup/job-types`, `/setup/invite`, `/join`), when its page is loaded, then it is the page from its feature's door
- [x] Given the router, when it is made, then no section page is loaded yet; the shell, not found, log in and create account pages are there at once
- [x] Given the router, then a link's section loads on hover, focus or touch (`defaultPreload` "intent")

## While a section loads (dom)

- [x] Given an owner on a page, when they open a section that takes longer than 200 ms to load, then the sidebar stays and the loading look shows in the content, then the page
- [x] Given an owner on a page, when the next section loads in less than 200 ms, then the loading look never shows

## A file that is gone (`apps/web/src/lazy-page.dom.test.tsx`)

- [x] Given an old tab after a deploy, when a section's file is missing, then the page reloads once, with the loading look until then
- [x] Given a page that reloaded by itself less than 10 minutes ago, when the file is still missing, then it does not reload again: "Something went wrong" shows with Try again
- [x] Given the last automatic reload was 10 minutes ago or more, when a file is missing, then the page reloads once
- [x] Given React mounts the error view twice, when a file is missing, then there is still exactly one reload
- [x] Given a tab that can't use `sessionStorage`, when a file is missing, then it does not reload: Try again shows
- [x] Given no connection, when a section can't load, then the page does not reload by itself: Try again shows
- [x] Given an open dialog with a field in it (New job), when a file is missing, then the page does not reload by itself: Try again shows
- [x] Given an open dialog with no field (the phone's menu), when a file is missing, then the page reloads once
- [x] Given Try again, when pressed, then the page reloads
- [x] Given a link under the pointer, when its file can't load, then nothing reloads and the page stays
- [x] Given a page that breaks for another reason, when it shows, then it does not reload and the error view is the one of today

## Build and size check

- [x] Given the web build, then its CSS still holds the rules of `features/ui/ui.css` (`[data-skeleton]`)
- [x] Given a build folder, when the first load is measured, then it is the gzip size of the script, `modulepreload` and stylesheet files `index.html` names, and no section file
- [x] Given an `index.html` that names a missing file, or no script, when measured, then it fails and says so
- [x] Given a first load at the budget, when the check runs, then it passes; one byte more fails with the size, the budget and how to raise it
- [x] Given no build folder, when the check runs, then it fails and says how to build
- [x] Given `ci.yml`, then the `quality` job runs the check after Build

## API (covered today by `web-host.test.ts`, no new test)

- Missing `/assets/*` answers 404, never `index.html` (HW5); hashed files are `immutable` for a year and
  gzipped (HW4); the page is `no-cache` (HW2)

## Permissions

- [x] Given no one signed in, when a section's address opens, then log in shows as today, and a section file that can't load reloads nothing

## Out of scope

- A smaller shell: the New job drawer and the bell on their own, supabase-js without storage and realtime, Base UI
- Loading all sections while idle, a budget per section, a service worker, keeping the files of old builds
- Any change inside `src/features/`; the phone app (`phone-bundle` check)
- Asking before a reload the person starts
