# Acceptance: phone format, "Other" jobs, day and time, act from Today

## Phone (B621)

- [x] Given `718`, `7185`, `7185550`, `7185550142` typed, then the text is `718`, `718-5`, `718-555-0`, `718-555-0142`
- [x] Given `+1 (718) 555-0142` or `17185550142` pasted, then it is `718-555-0142`
- [x] Given `+972501234567`, `555-CALL` or eleven digits that don't start with 1, then the text stays as typed
- [x] Given `718-5` with its last digit deleted, then it is `718`, with no dash left behind
- [x] Given the web field with `718-555-0142`, when a digit in the middle is deleted, then the caret stays there
- [x] Given every phone field of both apps, then it writes itself this way (`PhoneInput`; the +1 field of the phone's log in uses `typedPhone`)
- [x] Given a US number in a list, an email, an estimate or an invoice, then it reads `718-555-0142`

## Other (B622)

- [x] Given every pack with an `Other`, then it asks for `what`, a required text
- [x] Given a business made before, when the migration runs, then its pack's `Other` asks for it too; a type with fields or an archived one is left as it is
- [x] Given Other is picked in New job, then "What is the job?" shows under Job type, and an empty one stops the send
- [x] Given Edit job (both apps), when a type with fields is picked, then its fields show; an empty required one is said under it, and what was typed is sent
- [x] Given Edit job with the same type, then the fields hold the job's values, and an untouched form sends nothing

## Today (B623)

- [x] Given a row of Today's schedule or a job of Needs you (not a question: Money answers it), when it is pressed, then the job opens beside Today with its buttons
- [x] Given a job past its time that is not closed, then its row has Close, which opens Close job
- [x] Given jobs not closed from earlier days, then Close job opens the oldest one, and See all goes to Jobs when there are more
- [x] Given a change made there, then Today reads again

## Day and time (B625)

- [x] Given Pick a day, then Day says "Pick a day" and Time "Pick a time"
- [x] Given only a day, when the job is sent, then "Pick a time" shows under Time and nothing is sent
- [x] Given both, then the fields say the day and time in words, and the job is sent for them in the business time zone
- [x] Given today is picked, then hours that passed are not in the list
- [x] Given `DatePicker`, then arrows move by day and week, Page Up and Down by month, Enter picks, Escape closes
- [x] Given Edit job, then Day is the same picker and any future day can be picked
