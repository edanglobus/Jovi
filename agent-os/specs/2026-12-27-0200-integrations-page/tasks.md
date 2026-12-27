# Tasks: the Integrations page

Status: approved
Spec approved by: Edan, 2026-12-27 (screens, rules and paid extras)

Nothing starts before promotion PR #1041 and the whole integration base (#1048 and the parts after it) are merged.

First version, Google Calendar for the owner:

1. **B830** What the page needs from the base: when and why a connection broke, stop when its person leaves (a choice per app), close the stopped one, counts and Try now. db-reviewer, security review
2. **B831** Google Calendar behind a port with a fake: the "Servlex jobs" calendar, events, all upcoming jobs on connect and reconnect (after 1). Security review
3. **B832** Web: Settings > Integrations, the app's page, Reconnect, Disconnect (after 2)
4. **B833** Phone: the same, and the notice in the bell (after 2)
5. **B834** Google's yes: the icon, and what Google must check before other people can sign in. Edan's account, start it together with 1

Later:

6. **B835** A tech's own calendar (after 4). First ask Edan about keeping the key for up to a day to clean up
7. **B836** Extras: offer, price and monthly cost in `billing` (after B681). db-reviewer, security review
8. **B837** Admin web: Integrations, one business, warnings and their email (after 7, B682)
9. **B838** Owner's Plan: the price before yes, stop, limit reached (after 7, B685)
10. **B839** QuickBooks: its own spec first. The screens here are sketches. Check the price with Intuit
