# Acceptance

- Given a tech with a balance, when an owner opens it, then it shows who owes, the amount, how many jobs since when, the
  jobs behind it, and "Settle up" fixed at the bottom; with a balance of $0 or without `settlement.manage`, no button
- Given a line that adds to the balance, then its amount has no sign; one that takes from it has "−"
- Given full names, then a row on Money says "Dani owes $834.75"; two techs with one first name are
  "Dani L." and "Dani C.", and the whole names when that is the same too. A screen reader hears the whole name
- Given a tech's own Money, then a job reads "You took $140 cash, keep $49", and a line under the jobs says they can ask
- Given a settle-up, then it opens with who paid whom and the amount, its jobs, how it adds up, and Export
- Given no settle-up yet, then My settle-ups says "No settle-ups yet", not "Pick other dates"
- Given the web's panel of a tech, then its jobs have the phone's words, and the button says "Settle up"
- Given a refused, failed or offline read, then what showed before this change still shows or hides
