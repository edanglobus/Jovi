# Acceptance: web invite form, ready state and waiting list (B479)

Each line becomes one test with the same words. Luis Perez is invited by phone, Tom Nguyen by email.

## Form

- [x] Given Invite a tech is pressed, then the side panel shows Name, Send it by (Text, WhatsApp, Email; Text picked), Mobile phone and Tech share, with the focus in Name
- [x] Given Email is picked, then the field asks for an email and the button is "Send email invite"; Text and WhatsApp ask for a phone, with "Open Messages" and "Open WhatsApp"
- [x] Given a phone was typed, when Email and then Text is picked, then the phone is still there
- [x] Given an empty name and a bad phone or email, when the button is pressed, then each field says so, the first one has the focus, nothing is sent and no tab opens
- [x] Given a 40% default, then Business default reads "40% of each job, after parts"; given it can't be read, then there is no number
- [x] Given Business default, when sent, then no `techPercent` is sent; given "Only for Luis" at 0, 41 or 100, then that number is
- [x] Given a tech is open under the form, when a share is picked in the form, then the tech's picked share does not change
- [x] Given the business is Bright Home Services, then the message box reads "Bright Home Services invited you to join the team on Servlex:" and names no person and no percent
- [x] Given the business name can't be read, then the message reads "Join our team on Servlex:"

## Sending

- [x] Given WhatsApp, when the button is pressed, then the invite is made with channel `whatsapp`, and `wa.me` opens with the full number in digits and the message with the link
- [x] Given Text, when the button is pressed, then the invite is made with channel `text`, and an `sms:` link opens with the number and the message with the link
- [x] Given Email, when the button is pressed, then the invite is made with channel `email` and no phone, and nothing opens
- [x] Given WhatsApp, then its tab opens in the press, has no `opener`, and closes when the invite fails
- [x] Given the browser blocks the tab, then the ready state still offers copy link and the other ways
- [x] Given the button is pressed twice, then one invite is made
- [x] Given `already_member`, `rate_limited`, `validation_failed` or no answer, then its own line shows, every typed value stays and the button works again
- [x] Given the panel was closed before the answer, then nothing opens, no link shows, and the list is read again

## Ready

- [x] Given an invite by WhatsApp, then it reads "Invite ready", "Did the message to Luis go out?", "Waiting to join · works until Dec 29", and never "Sent"
- [x] Given it, then Open WhatsApp again and Send as a text carry the same link, and nothing more is asked from the API
- [x] Given Copy the link is pressed, then the link is copied and it reads "Copied"; given the browser refuses, then the link shows in a field to copy
- [x] Given Send by email is pressed, then it asks for an email and says the old link stops; when sent, then the invite is resent with channel `email` and the new link takes the old one's place
- [x] Given an invite by email, when Send the email again is pressed, then it is resent to the same email; when Send as a text is pressed, then it asks for a phone first
- [x] Given `emailSent` is false, then it says the email did not go out, never that it did, and offers the other ways
- [x] Given two resends in a row, then the second one uses the id of the first one's answer
- [x] Given a resend gets no answer, `invite_used` or a 404, then the old link is gone from the page, nothing can be sent with the old id, the list is read again and a line says what to do
- [x] Given a resend is refused before anything changed (`rate_limited`), then the old link still shows with the reason
- [x] Given a resend is on its way, then every way of the ready step is off, and on again with the new link
- [x] Given Invite another tech, then an empty form shows; given Done, X or Escape, then the panel closes and the link is nowhere on the page or in the cache

## Waiting list

- [x] Given waiting invites, when Team shows, then they are in their own table above the team, each with its phone or email, share, channel and days left
- [x] Given an invite with no channel (an installed app), then Sent by reads "Link"
- [x] Given an expired invite, then it reads "Email, expired" with Send again; given a link runs out while the page is open, then it turns expired
- [x] Given less than a day left, then it reads "1 day left"
- [x] Given a row or Send again is pressed, then the panel names the person, the day of the invite and the day its link ends, with the contact filled in, and nothing is sent yet
- [x] Given Send a new link, then the invite is resent with the picked channel and the contact in the field, and the ready state shows
- [x] Given Cancel invite, when it is confirmed, then `cancelInvite` is sent once, the panel closes and the invite leaves the list; Keep invite sends nothing
- [x] Given a cancel fails, then the dialog stays and says why
- [x] Given `invite_used` or a 404 on a resend or cancel, then it says so and the team is read again, still on screen
- [x] Given no invites, then there is no waiting table; given no techs either, then Team has one line and Invite a tech
- [x] Given a 390 px window, then each waiting invite is a card with the same facts and Send again

## Setup

- [x] Given `/setup/invite`, then it is the same form with the same three ways, with Skip and no sidebar
- [x] Given an invite was made there, then the ready state shows with Done, and Done opens Today
- [x] Given two businesses, then the invite and its message are for the one in the address
- [x] Given a resend in setup answers 403 or nothing, then the old link is gone, a line says why and Done opens Today

## Permissions

- [x] Given a person with no `team.manage`, when they open Team, then no invite is asked, listed or offered
- [x] Given the owner of A and a tech of B, then create, resend, cancel and the split are only asked for A
- [x] Given a create answers 403 or 404, or a resend or cancel 403, then the panel closes and no name, phone, email or link stays on screen
- [x] Given the page changes from business A to B with an invite open, then the panel closes and nothing of A is on screen
- [x] Given the ready step or a WhatsApp send on its way, when the session ends, then no link stays on screen and the tab closes

## First load

- [x] Given the web build, then the first load is under 350,000 bytes and the form is not in it

## Out of scope

- The Team table, search and header in v4 (B348); the setup step's look, Skip for now and phone preview (B472)
- The phone app (B480); links that open the app directly (B315); automatic SMS or WhatsApp (B119)
- Changing the name or share of a waiting invite: cancel it and invite again
