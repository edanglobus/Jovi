# Acceptance: the Integrations page

## Owner

- [ ] Given a member without `business.manage`, when they open Settings or the business page, then Integrations is not there
- [ ] Given no app is available to the business, when the owner opens Settings, then there is no Integrations tab or row
- [ ] Given an app that is not in the plan, when Integrations opens, then it is not named there, and Plan names it if a visible plan offers it
- [ ] Given nothing is connected, when Integrations opens, then the apps to add are shown with no empty "Connected" list
- [ ] Given a connected app, when its page opens, then it shows the account, when it last worked, its settings and Disconnect
- [ ] Given an app before connecting, when its page opens, then it says what it does and what stays private
- [ ] Given the owner says no at Google, when they come back, then nothing is connected and the page says so with Try again
- [ ] Given a sign in older than 10 minutes, when it comes back, then the page asks to start again
- [ ] Given a wrong key, when Connect is pressed, then the field says the app refused it and nothing is saved
- [ ] Given a setting is changed and the save fails, when the answer comes, then the old value is back and the page says so
- [ ] Given the connection broke, when the owner looks, then the bell has one notice, and the app's page says since when, with Reconnect
- [ ] Given it was reconnected, when it works again, then the notice on the page is gone and what was missed is sent
- [ ] Given Disconnect, when it is confirmed, then the app is under "Add more" and its key is deleted
- [ ] Given Disconnect, when Keep connected is pressed, then nothing changed
- [ ] Given a monthly limit is reached, when the app's page opens, then it says so and when it starts again, and jobs still save

## Google Calendar

- [ ] Given a connected calendar, when a job is made, moved or canceled, then its event is added, moved or removed in "Servlex jobs"
- [ ] Given jobs were made, moved and canceled while it was broken, when it is reconnected, then the calendar matches Servlex for all upcoming jobs, with no doubles
- [ ] Given the owner deleted "Servlex jobs" in Google, when the next job is sent, then the calendar is made again with all upcoming jobs
- [ ] Given Google's answer to making the calendar is lost, when it is tried again, then all events are in one calendar and any other is empty
- [ ] Given the default settings, when an event is made, then it has no customer name, phone, price or note
- [ ] Given the sign in, when Google shows what we ask for, then it is only calendars Servlex made

- [ ] Given 14 upcoming jobs and 3 old ones, when Google is connected, then 14 events are made and the page says "14 jobs added"
- [ ] Given Google fails for one job, when the page opens, then it says so with Try now, and trying again makes one event, not two
- [ ] Given another account is chosen, when it connects, then upcoming jobs are in the new calendar and the old one gets no more changes
- [ ] Given the person who connected it leaves, when the next job is made, then nothing is sent to their account, the owners get a notice, and the page says what was sent before stays there
- [ ] Given that stopped connection, when another owner connects their account, then the page shows one Google Calendar, connected

## App icons

- [ ] Given an app whose icon we may not use, when it is listed, then our neutral icon and its name are shown

## A tech's own calendar (second step)

- [ ] Given a job the tech has not accepted, when their calendar is read, then the job is not in it
- [ ] Given a job is done, when the event is read, then it has no address
- [ ] Given the tech leaves, when their calendar is read, then upcoming jobs are gone and the key is deleted after (only if Edan says yes to keeping the key for up to a day)

## Us

- [ ] Given an app with an empty cost, when an admin turns it on, then it is refused with `cost_needed`
- [ ] Given an extra, when a business doesn't have it, then its routes answer 403 `feature_off`
- [ ] Given an extra turned on at $10, when the price becomes $15, then that business still has $10
- [ ] Given an extra is stopped on the 10th, when the month ends, then it goes off, and it worked until then
- [ ] Given waiting jobs at the limit, when the new month starts, then they are sent
- [ ] Given a paying business that costs more than it pays, or a shared limit at 80%, when it happens, then admins get one email and Businesses shows it
- [ ] Given the phone app, when Plan shows an extra, then there is no price
- [ ] Given the admin page, when any answer is read, then it has no account label, key, customer or job

## Out of scope

- Prices, Stripe, changes coming back from Google, QuickBooks and Quo themselves
