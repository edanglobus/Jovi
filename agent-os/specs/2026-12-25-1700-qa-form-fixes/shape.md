# Shape: phone format, "Other" jobs, date and time picker, act from Today (B621, B622, B623, B625)

Edan's QA pass of 2026-12-25 (issue #914), points 2, 3, 4 and 6. Web and phone, as decided on 2026-12-22.

## B621 Phone format

US numbers are written `718-555-0142` everywhere, and take that shape while they are typed.

- `typedPhone(text)` in `@jovi/shared`: digits group as 3-3-4 as they come. A pasted or auto filled
  `+1 (718) 555-0142` becomes `718-555-0142`. Another country's number, letters and more than ten digits
  stay as typed: the field must not hide a mistake
- `PhoneInput` in `@jovi/ui/web` and `@jovi/ui`: `Input` that hands out the shaped text. On the web the caret
  stays after the same digit when a number is changed in the middle
- `formatUsPhone` gives `+1 718-555-0142`, so lists, emails, estimates and invoices write it the same way.
  An invoice already saved as a PDF keeps its look. What is sent is E.164, as before

## B622 "Other" asks what the job is

- The packs' `Other` has one required text field, `what`: "What is the job?". The field machinery of F1 does
  the rest: it opens under Job type, is checked by the API and shows on the job and to its tech
- Businesses that already have `Other` from a pack get the field too, by migration, when that type has no
  fields. A type an owner named "Other" by hand has another key and is left alone
- **Edit job had no fields at all**: a change to a type with a required field (`Other`, and `Rekey` before)
  was always refused. Both apps now show the picked type's fields under Job type, filled with the job's own values

## B623 Act on a job from Today

- Web: every row of Today's schedule opens the job in the side panel, over Today. It is the panel of Jobs, so
  Close, Edit, Assign and Cancel are there. A row that waits for its close ("Not closed") has a Close button
- The phone's Today already does this for the tech (the next job's step is a button) and opens the job for the
  owner. The owner's Close on the phone is B522

## B625 A clear day and time

- `DatePicker` in `@jovi/ui/web`: a button with the day in words that opens a month. Past days are off
- New job, web: Day and Time say "Pick a day" and "Pick a time" while empty. Time is a list of quarter hours;
  hours that passed today are left out. Under them, once both are picked: "Sat, Dec 27 at 2:00 PM".
  A missing one is named under its own field ("Pick a time"), not "Required"
- Edit job uses the same two
- The phone has its own system picker and keeps it

## Out of scope

Address, notes, price and urgent in Edit job (B628), a day picker in the Jobs filters.
