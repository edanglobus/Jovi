# Shape: New job and Who goes

Asked by Edan on 2027-01-02. Design **approved by Edan on 2027-01-02, 09:43 UTC**. Pictures: `design/v4/servlex-look/new-job-and-who-goes`.
Only the page before the job is sent, and the send itself.

**In release PR #1182: the team only** (Edan, 2027-01-02 09:47 UTC, one release with all running changes). Built: New job, and Who goes with the
owner's own techs, several at once, the first yes wins. The offers of today do that, so no API change. **The release after**: businesses and
WhatsApp (B1037, B1038). Until then their buttons, rows and the Outside tab are not shown.

## What Edan decided

- "Who goes?" is its own page after New job. Besides its button, New job has a WhatsApp button; the chat is picked in WhatsApp
- A job can be sent right from New job. Nobody is on it until someone says yes
- Several can be asked at once: techs, connected businesses, people by link. **The first yes wins**, for WhatsApp links too, knowing that a
  link can be passed on (ADR 0024). There is no Give step
- "Tap and change ... dont need a done button, just when moving on or tap out side of the box it will save"
- Time: Now is picked. Other time is a small calendar with the hour and the minutes
- The source has its own row
- No detail the app has today is lost, and a usual job for a known customer is two presses

## New job

- **Customer**: phone, name and address, three rows in one group. Typing in any of them finds the customer; the list floats and moves nothing
- **What is it?** The five most used types and More. Under them only the questions of the picked type. A car is one row that opens make,
  model and year. Answers are kept when the type changes and only the current type's are sent
- **When?** Now or Other time. Minutes in steps of 5. A time that has passed moves to the next one that has not. The pill then says the time
- **Price**, from the price list until the owner types one. **Source**: "Came back" by itself for a customer with past jobs, else empty. Until
  B981 the list is today's. **Note and more**: note, urgent, apartment or gate, email, tax, how long. What is filled in shows on the row
- The button says what is missing ("Next: phone") and goes there, then "Choose who goes"
- A wrong value stays as typed and says what is wrong. Cancel with anything typed asks: Save for later or Throw it away
- No Change button on this page. An empty row has "+ Add". The rest of the app keeps its Change button

## Who goes

- **Your team**: each with the app's line of the day and Free or Busy until. Squares, so several can be picked. "I'll take it" is last, with Take
- **Outside** (not in this release): connected businesses with the split for this job, saved people, and WhatsApp for anyone
- A caller without `job.assign` and an owner with no techs get no Who goes: New job makes the job
- Nobody picked: the button asks everyone free. The button always says who will be asked
- Decide later saves the job with nobody on it
- After sending: who was asked, I'll take it, Ask more people
- **Web**: one window. New job is at the left and the team's calendar at the right. A press on an empty hour picks that person and time;
  with two or more picked they stay and only the time moves. Under 1,000 px the list of techs stands under the form in place of the calendar

## Defaults (Claude's, may change)

- A business sees town, price and what it keeps before the yes; a link page shows no price and no customer before it
- On the web Cancel closes at once and offers Undo, and the draft is kept, as today; the phone asks
- The price is filled in from the price list only when the type has one price there; a range is shown in gray
- The five job types are the first five of the business's own order
- Left as today: the business picker, the warning about an open job, several addresses of one customer, drafts, techs who take no offers

## Not here

- Connecting two businesses, closing and money of a passed job: `2026-12-26-1000-pass-to-business`, pictures in `design/v4/servlex-look/pass-to-business`
- The link page and its yes: B849
