# Same look everywhere

The last pass of the design pass (Edan, Dec 27: "All pages and what ever exist in the app", "I want it to be professional
application"). Every group is approved; this makes what was left behind look and read like them. Look and words only: no
API, no money rule, no access rule changes.

## Decided

- The phone's small sheets (Job actions, Cancel job, Filter jobs, Saved sets, Settle-up day, the business of a new job)
  share one frame, `BottomSheet` in `features/shell`, with the rows and buttons of every page. A route that opens as a
  sheet stays a `SheetPage`
- One thing has one name on both apps: Directions (the web said Map), "Your Excel file is ready" (the list said export)
