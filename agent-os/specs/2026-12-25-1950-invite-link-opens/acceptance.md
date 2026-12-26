# Acceptance: an invite link always opens, and can be pasted

## Whole way in (API)

- [x] Given an email invite, when a person with no account opens its link, signs up and joins, then they are on the team, no invite waits, and a job reaches them
- [x] Given an invite by text or WhatsApp, when the owner of another business logs in and joins, then they keep their business and get jobs from both
- [x] Given an invite for a tech, when someone already on the team joins with it, then nothing changes for them and the link still works for the tech

## Phone

- [x] Given the app is already open, when an invite link is tapped, then the Invitation screen names the business
- [x] Given an invite is on screen, when another link is tapped, then it names the other business
- [x] Given Join a team, when the link or the whole message is pasted, then the invite opens; given other text, then it says that is not an invite link
- [x] Given an old link was opened before, when Join a team opens, then it asks for a link
- [x] Given a person already on the team, when they press Join, then it says so and they stay on the sheet
- [x] Given a person in no business, when Today opens, then it offers Join a team and not "Coming soon"
- [x] Given Me, then Join a team is there
