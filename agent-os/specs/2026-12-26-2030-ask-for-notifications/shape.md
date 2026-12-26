# Shape: ask for notifications after joining (B790)

Edan, 2026-12-26, to "Should the app ask people to turn on notifications right after they join? I recommend yes, so techs
don't miss jobs": "Yes". Today a person has to find Me > Notifications, so a tech can miss jobs without knowing.

- **When**: the first time Today shows to a person who is in a business and whose phone was never asked. That is right after a
  tech joins and right after an owner sets up a business. One rule instead of a call in each of those flows, so it also covers
  a person who joined on the web, on another phone, or closed the app in between, and people who are in a business already
- **What**: "Don't miss a job", the approved page (design/v4/empty-states, B354) that Me > Notifications opens. Only its
  "Turn on notifications" asks the phone (F17: explain first)
- **Once**: the phone keeps, per person, that the page was shown, saved before it opens, so Not now, a swipe back and a closed app
  all count. A yes takes the note away: an iPhone moves it to a new phone or a new install, which has to be asked again.
  This phone is not asked twice, as its answer is no longer "never asked"
- **Android** (13 and up) says "denied" before it was ever asked, so Me > Notifications sent people to the phone's settings and
  nothing could ask. "Denied" that can still be asked now counts as never asked. The note is also saved when the page is
  answered from Me, and on Android a yes keeps it, as "off again" looks the same there as "never asked"
- **Never over the join sheet**: Today waits until it is closed
- **A full page, not a sheet**: opened from Today it is the first page of the Notifications stack, which has nothing to be a
  sheet over: on an iPhone its title would sit under the clock. So it is a normal page with room for the clock, from Me too
- **An owner's words**: the page speaks to a tech ("The first tech to accept gets the job"). Someone who sends jobs reads what
  they hear about, the same rows as the empty inbox (`hear.ts`)
