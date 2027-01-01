# Acceptance: the shared side panel and the job (B374)

Each line becomes one test with the same words. (k) runs in a real browser (`visual/keys.spec.ts`).

## The shared panel

- [x] Given a Drawer, then it is 560 px wide, and its head and footer are outside the part that scrolls
- [x] Given `modal` false and a page 1200 px or wider, then there is no dimmed page and no `aria-modal`, and a press outside does not close it
- [x] Given `modal` false and a page under 1200 px, then the page behind is dimmed, it is `aria-modal`, and a press on the dimmed page closes it
- [x] Given `modal` true at any width, when the dimmed page is pressed, then the panel stays open
- [x] Given a page under 600 px, then the panel fills the screen and nothing scrolls sideways (k)
- [x] Given `back`, then the link with its label is above the title and calls `onBack`
- [x] Given `main` and `actions`, then `main` is the last button; under 600 px the actions are in the More menu and `main` stays
- [x] Given only `actions` under 600 px, then the last one stays a button and the rest are under More
- [x] Given no footer content, then there is no footer
- [x] Given a keyboard, then Escape closes the panel and focus goes back to what opened it; Tab stays inside a dimmed panel and can leave one beside the page (k)
- [x] Given reduced motion, then the panel does not slide

## The job beside the list

- [x] Given a page 1200 px or wider, when a job is opened, then the list keeps room for the panel, and another row changes the panel and takes the focus back on close
- [x] Given a job, then the head shows the status, number, customer, job type, time, length and tech; an urgent job has its mark
- [x] Given a job with no customer name, then the title is the job type
- [x] Given a phone and an address, then Call is `tel:`, Text is `sms:` and Map opens the address in maps; given none, then those links are not shown
- [x] Given the details, then address, phone, "Found you on", the custom fields in the API's order, notes and "Open {name}" show, and an empty field hides its label
- [x] Given a job with status changes, then History shows them newest first; an offered job starts with "Waiting for accept"
- [x] Given the details are loading, then the head shows from the row with "Loading details…" and no footer
- [x] Given the details fail to load, then the head stays with "The details didn't load" and no footer, and Try again loads them

## Who can take it

- [x] Given a `new` job and `job.assign`, then free techs come first, then busy ones, each with "Free until 5:15 PM" or "Free from 4:15 PM" (B957), their jobs that day, and Assign
- [x] Given Assign on a free tech, then `assignJob` is sent once and the job and list are read again
- [x] Given Assign on a busy tech, when the API answers `tech_busy`, then the overlap question shows; Assign anyway sends `allowOverlap`, and Pick another sends nothing
- [x] Given a failed assign, then its reason shows, with Try again only when no answer came; after the panel closed, the page names the job
- [x] Given 2 free techs, then the main button reads "Send to 2 free techs" and sends `sendOffers` once with their ids
- [x] Given a free tech who declined, holds the job or is the caller, then they are not counted or sent
- [x] Given no free tech, then the send button is not shown and busy techs can still be assigned
- [x] Given the send answers 400 for one tech, then that tech is not counted and the button shows the new count
- [x] Given the send gets no answer, then "Try again" sends the same call; given `job_not_open`, then the job is read again and says it was taken
- [x] Given Send to the free techs, when it fails after the panel moved to another job or closed, then the page names the job and why, and opening that job again takes it away
- [x] Given the techs fail to load, then only that section says so, with Try again
- [x] Given Assign tech in a row, then the panel opens on that job and nothing is sent
- [x] Given a job a tech gave back, then the panel says who gave it back and their reason

## The footer by status

- [x] Given `new`, then the main button is Send to N free techs, with Edit job and Cancel job
- [x] Given `offered`, then the main button is Resend, with Edit job and Cancel job; the banner says who was asked and since when, and each tech has Assign
- [x] Given `accepted`, `on_the_way` or `arrived`, then there is Edit job and Cancel job and no main button
- [x] Given `done`, then there is only Correct the amount
- [x] Given `canceled`, then there is no footer

## Money

- [x] Given an open job, then Money shows the quote (or the type's price range) and the tech share, "Set when the job is closed"
- [x] Given Change on the tech share, then Save share is off until the pick changes, saves it, and Cancel sends nothing
- [x] Given Change on the tech share, then the picked choice has the focus, and Cancel or Save gives it back to Change
- [x] Given a done job whose tech has the money, then Money is the first section: amount, method, parts, share, "Dani keeps" and "Dani gives you", as the API sent them
- [x] Given a done job whose business has the money, then it shows "You give Dani" and "You keep" as the API sent them
- [x] Given the business loses money on the job, then its line is not green; a gain is
- [x] Given no parts, then the Parts row is hidden; given a $0 job, then $0.00 shows
- [x] Given Correct the amount, then the form opens in the same panel, dimmed, with a Back link to the job, and Back or Cancel sends nothing
- [x] Given typed text in that form, when the dimmed page is clicked, then the form and the text stay
- [x] Given a saved correction, then the panel shows the job with the new money
- [x] Given an amount below the parts, then "Are you sure?" shows and Escape closes only that question

## Kept from today's drawer

- [x] Given a done job with a photo, then it shows after Money and opens full size; Escape closes only the photo
- [x] Given `job.close`, then the Estimate card shows after Money
- [x] Given Cancel job, then the reason dialog opens; after it, the panel says "Job canceled."
- [x] Given Edit job or Resend, then today's form opens, and Cancel there returns to the job
- [x] Given a job open behind Filters or New job, when Escape is pressed there, then only that drawer closes
- [x] Given a phone's window, when Cancel job is picked under More and the dialog closes, then the focus is on More
- [x] Given a tech with no name now, then the panel reads "Removed person"

## Permissions (display only; the API checks every call)

- [x] Given no `customer.view`, then "No access to customer details" shows, with no Call, Text, Map or fields
- [x] Given no `job.assign`, then there is no Who can take it, Send or Resend, and the free techs are not asked for
- [x] Given no `job.create`, `job.cancel` or `team.manage`, then there is no Edit job, Cancel job or tech share
- [x] Given no `job.change_amount_after_close`, then a done job shows amount, method and closed time, with no split and no Correct the amount
- [x] Given business A's open job, when the business changes to B, then the panel closes and nothing of A is asked for or shown

## Out of scope

- Close the job (B321), New job (B380), customer and tech panels (B469)
- Moving Edit job, Resend to, filters and the other old Drawer users (B470)
- New API fields; the phone app; tech accounts on the web (B425)
