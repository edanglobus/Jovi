# Acceptance: invite a tech by text, WhatsApp or email

## API

- [x] Given an owner, when they invite with channel `email` and an address, then one email goes out in the business's name with a Join button to the https link, and `emailSent` is true
- [x] Given channel `text` or `whatsapp` with a phone, when the invite is made, then no email or SMS is sent and the answer has the https link
- [x] Given the public web address in config, when an invite is made, then its link is `<that address>/join#t=<token>`
- [x] Given a call with a phone and no channel (an installed app), when the invite is made, then it works as before
- [x] Given channel `email` with no email, or `text` or `whatsapp` with no phone, when sent, then the answer is 400
- [x] Given the email provider fails, when an email invite is made, then the invite stays, `emailSent` is false and no log holds the address or token
- [x] Given an open invite for the same email in the business, when a new one is made, then the old link stops
- [x] Given a phone or email of an active member, when invited, then the answer is 409 `already_member`
- [x] Given a resend with another channel and address, when it is sent, then the new link works, the old one stops, and the list shows the new channel
- [x] Given a resend with no channel (an installed app, or Copy link), when it is sent, then it makes a new link and sends nothing, also for an email invite
- [x] Given 20 invite emails from a business or 3 to one address in a day, when one more is asked, then the answer is 429 and nothing is sent
- [x] Given an invite with no phone, when a tech joins with it, then they become a tech with its share and their own phone is unchanged
- [x] Given a tech, or an owner of another business, when they create, list, resend or cancel, then they are refused
- [x] Given a person deletes their account, when invites are read, then their invited email is gone, like the phone; an owner's erase closes an open invite to it

## Join page

- [x] Given a live link, when it opens in a browser, then it names the business and the invited person, and Open the app opens `jovi://join` with the same token
- [x] Given a used, expired, replaced or canceled link, when it opens, then it says the link no longer works and to ask the owner for a new one
- [x] Given the page loads, when requests are made, then the token is in no path, query or referrer
- [x] Given no store addresses in config, when the page shows, then there are no store buttons

## Web and phone form

- [ ] Given the form, when Email is picked, then the field asks for an email and the button is "Send email invite"; Text and WhatsApp ask for a phone
- [ ] Given WhatsApp, when the button is pressed, then `wa.me` opens with the full number in digits and the message ready
- [ ] Given Text, when the button is pressed, then the Messages app opens with the number and the message ready
- [ ] Given WhatsApp or Messages can't open, when the button is pressed, then the ready screen still offers copy link and the other ways
- [ ] Given `emailSent` is false, when the answer comes, then the screen says the email did not go out and offers another way

## Team

- [ ] Given an owner on the phone, when they open Me, then Team is there; a tech without `team.manage` has none
- [ ] Given waiting invites, when Team shows, then each has its channel, days left or "link expired", and Send again on expired ones
- [ ] Given a waiting invite, when Cancel invite is confirmed, then its link stops and it leaves the list
- [ ] Given no techs and no invites, when Team shows, then it has one line and Invite a tech
