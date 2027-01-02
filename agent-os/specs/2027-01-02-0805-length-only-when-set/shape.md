# Shape: a job's length only when somebody set one (B1024)

Edan, 2027-01-02: "Also remove the estimate for how long it should take if the user dont want to mention it."

## Decisions

- Every job still has a length inside, its job type's usual one, for the calendar, who is free and the reminder. It is **said** only when it differs from the
  usual one: then somebody set it. Nobody has to say one
- One rule, `saidLength` in `@jovi/shared`, on the phone, the web and the page an outside tech opens by a link
- No new column: an edited type is a new row (B112), so a job keeps the usual length it was made with. Somebody who sets exactly the usual length sees
  the same as before they chose, in the field too, so nothing is lost
- The busy question doesn't count with a guessed length any more: it says when the tech is booked and with what
- The calendar keeps its blocks from start to end. Its panel lost only "about 1 hour", which said the same twice
- A tech's job page reads the usual length from a new function (`jobs.own_usual_length`). An old copy on a phone without it says no length
