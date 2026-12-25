# Acceptance: a tech's page with share, private notes and days off

## API and database

- [x] Given notes for a tech, then they are saved trimmed, and blank clears them; the audit log never holds the text
- [x] Given a tech, then nothing they can read has the notes
- [x] Given a first and a last day, then the days off are saved; a last day before the first, more than a year, or days that overlap others of the same tech are refused
- [x] Given the same request again, then it answers the saved one
- [x] Given the list from a day on, then it has only days off that end on that day or later, by first day
- [x] Given no `team.manage`, then nothing can be changed; given no `job.view_all`, the list is refused
- [x] Given another business's tech, then not found
- [x] Given a tech is erased, then their notes and days off are gone

## Web and phone

- [x] Given a tech's panel or page, then share, notes and days off can be changed there. Web says when each is saved; on the phone the page closes, and days off show as a row
- [x] Given days that overlap, then a line says so and what was picked stays; a last day before the first can't be picked
- [x] Given a tech who is off today, then the Team list says until when
- [x] Given a tech who is off, then the calendar says so on their column or row
- [x] Given a list to pick a tech for a job's day, then who is off that day says until when, and can still be picked
- [x] Given the days off or the business's time zone can't be read, then the page says so with Try again, and the rest works
- [x] Given no `job.view_all`, then the page has no days off
- [x] Given notes or days not saved yet, then opening a job in the web panel, closing it, or saving the phone page does not lose them

## Room in the phone app

- [x] Given a contract file, when the phone app is built, then its docs are gone, and its codes, schemas and checks stay
- [x] Given any other file, then its words stay
- [x] Given the shared package's door, then the phone gets nothing for openapi.yaml's writer, and no phone code reads the docs
