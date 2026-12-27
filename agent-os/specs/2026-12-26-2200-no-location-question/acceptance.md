# Acceptance: the app does not ask for location (B801)

- [x] Given a phone with the location library, also one that allowed location before, when the app starts, then the library is never loaded, so nothing can ask for or read the location
- [x] Given On my way for the first time on the job page, then no question shows and the move goes with no point
- [x] Given a phone that has no location for the app, when On my way or Arrived is tapped or an offer opens, then nothing shows and nothing is measured (tests of B87 and B62)

## Out of scope

- The switch per tech (B802), closing without Arrived (B803), the words about the customer's email (B804)
