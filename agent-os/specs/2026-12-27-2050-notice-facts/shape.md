# Shape: a notice says which job it is about (B886)

Found in the QA round Edan asked for on 2026-12-27: a push says "Job taken" and nothing else, so an
owner with three open jobs has to open the app to learn which one, and by whom.

## Decisions

- Every notice about a job carries: the kind of work, the town (or the postal code), the planned time, urgent and the first name of the tech it is about
- Read when the push goes out and when the page is read, as that reader sees the job now. Null when they may not see it
- Never the customer, the street or an amount: a push shows on a locked phone (as B208)
- The tech is named only to people who see every job. "Taken" and "handed back" name who did that then, not who holds the job now. A job taken from its tech since names nobody, except on those two
- The push gets one plain line under its title: "Rekey · Austin · Dec 28, 4:00 PM · Dana". The final words belong to the design work
- Facts that can't be read don't stop the push: it goes out with its title alone
