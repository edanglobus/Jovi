# Acceptance: phone Team screen and invites (B480)

Each line becomes one test with the same words. Luis Perez is invited by phone, Tom Nguyen by email.

## Team

- [x] Given an owner on Me, then there is a Team row that opens Team for their first business by id; a tech with no `team.manage` has none
- [x] Given waiting invites, then each has its name, "By text", "By WhatsApp", "By email" or "By link", and its days left, in the API's order
- [x] Given an expired invite, then it reads "By email · link expired" in the warning tone with Send again; given a link runs out while the page is open, then it turns expired
- [x] Given an invite made this minute, then it reads "7 days left", never 8; given less than a day left, then "1 day left"
- [x] Given a row or Send again is pressed, then the waiting invite opens with only its id in the address, and nothing is sent
- [x] Given members, then Techs lists those who do not manage, with phone and the percent in use; a turned off one says so and is not counted in "3 techs"
- [x] Given a tech with no name, then their phone is the title
- [x] Given a tech with no phone, then the line is "Turned off" or nothing; given no name too, then the title is "No name"
- [x] Given no techs and no invites, then Team has one line and Invite a tech
- [x] Given an invite was made, sent again or canceled, or the page comes to the front, then the team is read again
- [x] Given the phone is offline with a team read before, then it stays with an offline line; given a failed first read, then there is Try again

## Form

- [x] Given the form opens, then it has Name, Send it by with Text picked, Mobile phone and Tech share with Business default picked
- [x] Given Email is picked, then the field asks for an email and the button is "Send email invite"; Text and WhatsApp ask for a phone, with "Open Messages" and "Open WhatsApp"
- [x] Given a phone was typed, when Email and then Text is picked, then the phone is still there
- [x] Given an empty name and a bad phone or email, when the button is pressed, then each field says so and nothing is sent
- [x] Given a 40% default, then Business default reads "40% of each job, after parts"; given it can't be read, then there is no number
- [x] Given Business default, when sent, then no `techPercent` is sent; given "Only for Luis" stepped to 0, 41 or 100, then that whole number is, never under 0 or over 100
- [x] Given Bright Home Services, then the message box names the business and Servlex, and no person, percent or link; given the name can't be read, then "Join our team on Servlex"

## Sending

- [x] Given WhatsApp, when the button is pressed, then the invite is made with channel `whatsapp`, and `wa.me` opens with the full number in digits and the message with the link
- [x] Given Text, when the button is pressed, then the invite is made with channel `text`, and an `sms:` link opens with the number and the message with the link
- [x] Given Email, when the button is pressed, then the invite is made with channel `email` and no phone, and nothing opens
- [x] Given WhatsApp or Messages can't open, then the ready step says so and still offers every way
- [x] Given the button is pressed twice, then one invite is made
- [x] Given `already_member`, `rate_limited`, `validation_failed` or no answer, then its own line shows, every typed value stays and the button works again
- [x] Given the sheet was swiped away before the answer, then nothing opens and the team is read again; given it failed or the email did not go out, then an alert says so and names nobody
- [x] Given the session or the access ended, then a late answer shows no alert

## Ready

- [x] Given an invite by WhatsApp, then it reads "Invite ready", "Did the message to Luis go out?", "Waiting to join · works until Dec 29" in the business time zone, and never "Sent"
- [x] Given it, then Open WhatsApp again, Send as a text and Copy link or use another app carry the same link, and nothing more is asked from the API
- [x] Given the share sheet can't open, then a line says so and the other ways stay
- [x] Given Send by email is pressed, then it asks for an email and says the old link stops, with a way back; when sent, then the invite is resent with channel `email` and the new link takes the old one's place
- [x] Given an invite by email, when Send the email again is pressed, then it is resent to the same email; when Send as a text is pressed, then it asks for a phone first
- [x] Given `emailSent` is false, then it says the email did not go out and offers the other ways
- [x] Given two resends in a row, then the second one uses the id of the first one's answer
- [x] Given a resend gets no clear answer, `invite_used` or a 404, then the old link and id are gone, nothing can be sent with them, the team is read again and a line says what to do
- [x] Given a resend is refused before anything changed (`rate_limited`), then the old link still works from the ready step, with the reason
- [x] Given a resend is on its way, then every way is off, and on again with the new link
- [x] Given Invite another tech, then an empty form shows; given Done, then the sheet closes and the link is nowhere in a cache, route or storage

## Waiting invite

- [x] Given Tom's expired invite, then it reads "Invited by email on Dec 14. The link expired on Dec 21." with his email filled in; a live one reads "The link works until ..."
- [x] Given Send a new link, then the invite is resent with the picked channel and the contact in the field, and the ready step shows
- [x] Given Cancel invite, when it is confirmed, then `cancelInvite` is sent once, the sheet closes and the team is read again; Keep invite sends nothing
- [x] Given a cancel fails, then the dialog stays and says why; given `invite_used` or a 404, then the team is also read again
- [x] Given a cancel worked, when the buttons are pressed while the sheet closes, then nothing is sent with the dead id
- [x] Given an id that is not in the list, then the sheet says the invite is no longer there and sends nothing

## Permissions

- [x] Given a person with no `team.manage` in the business of the address, when Team or the invite sheet opens, then nothing is asked and it says the owner manages the team
- [x] Given the owner of A who is a tech in B, then every read, create, resend and cancel is only asked for A
- [x] Given a read, create, resend or cancel is refused (403, `no_business`), or a read or create answers 404, then no name, phone, email or link stays on screen
- [x] Given a team that was read, when a read is refused and the next one is offline, then no name, phone, email or link stays on screen or in memory
- [x] Given a typed form, when a read says the access is gone, then the name and contact go, nothing can be sent and Team is read again
- [x] Given a create is on its way, when a read says the access is gone, then its answer shows no link, opens nothing and gives no alert

## Shared and UI

- [x] Given Get started's "Invite your first tech", then it opens the same form
- [x] Given Help, then "How do I invite a tech?" says Me, then Team, and no longer "only for that number"
- [x] Given the share choices, then − and + can be reached by a screen reader outside the radio, also in Owner job and Job types
- [x] Given a `SheetPage`, `TabPage`, `Segmented`, `FormNote` or `TextLink` without its new prop, then it looks as before
- [x] Given both platforms' bundles, then they are under `bundle-limit.json`, unchanged, with no new library

## After merge, on a real phone

Nothing here ran on a phone or a simulator. Check once on iOS and once on Android:

- [ ] Open Messages: Messages opens with the number and the whole message, and the link in it works
- [ ] Open WhatsApp: the chat with that number opens with the message; with no WhatsApp on the phone, the ready step says so
- [ ] Copy link or use another app: the share sheet opens over the invite sheet, and closing it leaves the ready step
- [ ] VoiceOver and TalkBack: each new step is announced, − and + can be reached, "Send Tom Nguyen's invite again" is read out

## Out of scope

- A tech's own page, share, turn off, erase and past members on the phone (web only; no design)
- The web reading its invite rules from `@jovi/shared`: a follow-up once PRs 813, 815 and 817 are in
- Phone setup's invite step (B473), one Me row per business (B476), links that open the app directly (B315), automatic SMS or WhatsApp (B119)
- Changing the name or share of a waiting invite: cancel it and invite again
