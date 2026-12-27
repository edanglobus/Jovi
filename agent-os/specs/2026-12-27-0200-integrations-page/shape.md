# Shape: the Integrations page, and our control of cost and price

Status: **approved by Edan on 2026-12-27**, paid extras included. Asked the same day: owners manage their integrations, we manage cost and what we
charge, "take inspiration from anthropic connectors managing". Screens: `design/v4/integrations`.
Builds on the integration base (ADR 0027, PR 1048) and paid features (ADR 0025, B677 to B687). Nothing here is in the Dec 27 release.

## Owner

- Web: Settings > Integrations. Phone: the business page > Integrations. Only with `business.manage`
- The list is `GET /integrations`: connected apps first, each with its status, then the apps to add. No app available: no tab, no row
- Nothing connected yet: the apps to add are the page. Web with a connected app: **Add an app** opens them in a dialog
- Only apps that work today and are in this business's plan. No "coming soon". Others are named on Plan only
- One page per app: account, last worked, settings (saved at once), what it does, what stays private, Disconnect last
- Before connecting, the same "what it does" and "what stays private" is shown. The words live with the app's screen code
- `sign_in` opens the vendor's page. `key` is a field with the three steps to find it. Refused: the reason under the field, nothing saved
- Broken: an amber notice with one **Reconnect**, plus one notice in the bell to every holder of `business.manage`. Never a banner on Today
- Disconnect asks once and says what stays in the other app. Red filled only in that dialog
- After connecting: progress, then "14 jobs added" with one example event and Done. The page can be left, it goes on by itself
- "Missing an app? Tell us which one" opens the feedback form (B327)
- Techs see nothing in the first version

## First version and later

| First version (Google Calendar)                            | Later                                                        |
| ---------------------------------------------------------- | ------------------------------------------------------------ |
| List, before connecting, adding jobs, done, the app's page | A tech's own calendar (first thing after)                    |
| Jobs that didn't get there, with Try now                   | More than one app, apps with a key                           |
| No at Google, stopped working, reconnect                   | Extras: price, stop, limit (with the admin page)             |
| Change account, the connecting person left                 | Activity list and the line on the job page (with QuickBooks) |
| Disconnect, ask for an app                                 | QuickBooks set up (its own spec), admin pages and warnings   |

## App icons

The real icon, unchanged colours and shape, on a white tile with clear space, next to the app's full name, never bigger than
Servlex's own mark and never with the word "partner". In a warning the icon is our amber sign, never the vendor's recoloured.
Permission missing at build time: the app's name with our neutral icon. The icon files ship with the app, never loaded from a vendor's site.

| App             | Taken from                                                                                                         | Permission                                                                                                                                                                                                                                                                      |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Google Calendar | The icon Google serves for its product logos (www.gstatic.com, calendar_2026), shown in Google's Calendar API docs | ASK FIRST. Google lists product icons under "ask first": request in the Partner Marketing Hub (https://about.google/brand-resource-center/products-and-services/)                                                                                                               |
| QuickBooks      | The symbol in the logo on https://design.intuit.com/quickbooks/logo/                                               | Allowed to show that an app works with QuickBooks, at least 16 px, unaltered (https://developer.intuit.com/app/developer/qbo/docs/go-live/publish-app/marketing-requirements). Build uses Intuit's own symbol file, its trademark notice and its "Connect to QuickBooks" button |
| Quo             | App icon served by quo.com (cdn.quo.com)                                                                           | ASK FIRST. No public brand rules found, so ask Quo in writing                                                                                                                                                                                                                   |

The pictures use the icons for design only. Google's rules are partly behind a sign in, so read them again when asking.

## Google Calendar, the first app

- One way: Servlex to Google. Scope `calendar.app.created`: Servlex makes the calendar "Servlex jobs" and can't see any other
- An event has the job type, time, address and tech. Customer's name only when the owner turns it on. Never price, notes, phone
- The id of "Servlex jobs" is a record link of a new kind, never a setting. The owner deleted that calendar in Google: we make it again and send the upcoming jobs
- Google's answer to "make a calendar" can get lost, and a second try makes a second calendar. The narrow scope can read a calendar by id
  but can't list them (calendarList.list needs more), so we can't look for the first one. Save the id before any event is sent, so a
  stray calendar is always empty, and make one try per job run, not a fast loop. Asking for a wider scope only for this isn't worth it
- Reconnect promises that missed jobs are added, so this app must do it: on `ConnectionReady` it sends all upcoming jobs again, and removes
  events of jobs canceled or deleted meanwhile. The words stay off the page until this is built and tested
- "No updates since" is `lastOkAt`, the last call that worked. `brokenAt` is only when we noticed, maybe hours later
- On connect: jobs from today on are sent. Earlier jobs are not. The event has a link "Open in Servlex"
- A job that fails is tried again for a day. The app's page says "2 jobs didn't get there" with Try now. One failed job is no bell notice
- The owner says no to "make calendars" at Google: nothing is connected, the page says what is missing, Try again
- Change account: the new account gets its own "Servlex jobs" with the upcoming jobs. The old calendar stays as it is and gets no more changes
- The connecting person leaves the business: sending stops in the same transaction, `brokenReason` `person_left`, every holder of
  `business.manage` gets a notice. Today the base keeps such a connection active, so jobs would go to a former member's own account. FIRST VERSION.
  This is a choice per app in its definition: yes for Google Calendar (a person's account), no for QuickBooks or Stripe (the company's account)
- Another owner then connects their own account: that is a new row, so the stopped one is closed at that moment and the page shows one
- What was already sent stays in the former member's calendar, and the page says so. Taking it out is part of the open question below
- Setting `jobs`: `all` or `with_tech`. Setting `customerName`: `yes` or `no`, default `no`

## A tech's own calendar, right after the first version

- On the tech's Me page. Only jobs the tech accepted. Job moved to another tech: the event goes. Job done: the address goes out of the event
- The owner can't see that calendar or its account. Price, notes and the customer's phone are never sent
- The tech leaves: upcoming events are removed first, then the key is deleted. Today the base deletes the key in the same transaction,
  so nothing could be removed
- NEEDS EDAN'S YES, asked with this step and not before: keeping the key for up to a day for that clean up changes the approved base rule
  "when a person leaves, their secrets are gone when it is saved". If yes: a "leaving" state where the key can only clean up, never send,
  and the record links live until it ends. If no: the page says the calendar stays. Same answer for an owner's calendar
- Clean up is one call that deletes the whole calendar we made: Google lists calendar.app.created as enough for it (https://developers.google.com/workspace/calendar/api/v3/reference/calendars/delete). Try it in the trial
- Open: a tech in two businesses has one connection per business, so two calendars in one Google account

QuickBooks and Quo are drawn to prove the page fits other kinds. Each gets its own spec. Quo stays "a later version" (Edan, 2026-12-20).

## Us

- An integration that needs control is a feature in `billing.features`, so plan, change for one business, limit, pause and history work as approved
- New: **an extra**. In each plan a feature is `in the plan`, `extra` (off until we turn it on, with a price a month) or `no`
- The extra's price is saved on the business when it is turned on. A new price is for new businesses only
- New: cost a month per connected business, next to cost per use. Both empty: the app can't be turned on. 0 is an answer
- Limit a month: same rule as today. Reached: the app stays, says when it starts again, and the job goes on
- New admin page Integrations: cost, price, connected, stopped working, on or off. It shows counts, never an account's label, key or customer
- One business: they pay (extras, later the plan), costs us (estimate), we keep
- Until Stripe (F13) an extra is turned on by hand after the owner pays. "Ask us about it" opens the feedback form
- The owner reads the price, that nothing else changes and how to stop before asking. Stop: it works to the end of the month
- Limit reached: waiting jobs go by themselves on the 1st. The owner can ask for more
- Warnings on Businesses, and by email to admins: a paying business costs us more than it pays this month, or all businesses together
  used 80% of a limit they share. A business that pays nothing (the pilot) gives no warning
- The phone app never shows a price or a way to pay (store rules)

## What the APIs lack

| Where                        | Needed                                                                                                        | Why                                  |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| `connectionSchema`           | `brokenAt`, `brokenReason` (`access_ended`, `key_refused`, `person_left`; anything else shows a general text) | When we noticed, and the right words |
| `billing.plan_features`      | `offer` (`included`, `extra`, `no`) in place of on or off, `extra_price_cents`                                | Extras                               |
| `billing.business_features`  | `price_cents`                                                                                                 | They keep their price                |
| `billing.features`           | `cost_month_micros`, both costs may be null                                                                   | Cost known before it goes live       |
| `GET /integrations/:id`      | count sent, count waiting, count failed, and a route to try now                                               | "14 jobs", "2 jobs didn't get there" |
| `integration` definition     | `sharedLimit` a month                                                                                         | Warning at 80%                       |
| `GET /plan`                  | price of an extra, web only                                                                                   | Plan page                            |
| `GET /v1/admin/integrations` | app, costs, offers, count connected, count broken                                                             | Admin page                           |

## Costs checked 2026-12-27

- Google Calendar API: free at the standard limits (https://developers.google.com/calendar/pricing)
- QuickBooks: writing is free, reading free to 500,000 calls a month for all our businesses together, then blocked until we move to a paid
  tier, about $300 a month by a third party (https://www.apideck.com/blog/quickbooks-api-pricing-and-the-intuit-app-partner-program)
- Quo: API in every plan, $0.01 a text, billed to the owner (https://www.quo.com/pricing)

## Order

1. Google Calendar with the owner's page, web and phone (after the base is merged). Ask Google for the icon at the start
2. A tech's own calendar
3. Extras and the admin page, with B679 to B683
4. The next app, with its own spec
