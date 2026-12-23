# Acceptance: Help screens, phone and web (B328)

Each line becomes one test with the same words. "Help" is the phone and the web page unless named. Words and rules: `shape.md`.

## Getting there

- [x] Given the phone's Me tab, when Help is tapped, then Help opens, and Back returns to Me
- [x] Given web Settings, when the Help tab is pressed, then `/settings/help` opens with Help marked as the current tab

## Common questions

- [x] Given an owner, then the phone lists invite, split, settle and offline, and the web also lists estimate (B333) and export
- [x] Given a closed question, when it is pressed, then its answer shows under it and it reads as expanded; pressed again, it closes
- [x] Given `INVITE_DAYS`, then the invite answer says that number of days
- [x] Given every question and answer, then none names a trade, the phone's none an estimate, and none says "Jovi"

## Email us

- [x] Given a support address in the config, then Email us opens `mailto:` to it, the address shows, and nothing says how soon we answer
- [x] Given no support address, then there is no Email us, no address, and Send feedback still shows
- [x] Given the phone can't open an email app, when Email us is tapped, then a line says so and names the address
- [x] Given the API has `SUPPORT_EMAIL`, when `/config.json` is read, then `EXPO_PUBLIC_SUPPORT_EMAIL` holds it; not set, then the key is left out
- [x] Given `EXPO_PUBLIC_SUPPORT_EMAIL` is not an email, when the config is read, then it fails with the name and never the value

## Send feedback

- [x] Given text, when Send is pressed, then `sendFeedback` gets the text, the screen (`me/help` or `settings/help`), the version and the device, for the person's first business (web: the shown one)
- [x] Given it was sent, then "Thanks. We got your feedback." shows and is read aloud, and the field is empty
- [x] Given an empty or only-spaces text, then Send can't be pressed
- [x] Given a trimmed text of 2000 characters, then it is sent; with 2001, then an error says how many to cut, nothing is sent and the text stays
- [x] Given pasted text with `\r\n` or a control character, when it is sent, then the lines stay, the control character is gone and the contract accepts it
- [x] Given Send is pressed twice fast, then one call is made, and Send is busy until the answer
- [x] Given a 429, then "You've sent a lot of feedback. Try again later." shows and the text stays
- [x] Given no answer comes (no connection, or the answer is lost), when Send is pressed, then "We couldn't check that it was sent. Try again." shows, the text stays, and nothing is sent later by itself
- [x] Given any other failure, then "We couldn't send it. Try again." shows and the text stays
- [x] Given a lost answer, when the same text is sent again, then it has the same Idempotency-Key; given changed text or a new message, then a new key
- [x] Given the person logs out or changes while it sends, then nothing of the answer shows to the next person

## Version, Terms and Privacy

- [x] Given version 1.0.0 and build 42, then the phone shows "1.0.0 (42)" and sends `1.0.0+42`; without a build, "1.0.0" and `1.0.0`
- [x] Given a web build with commit `a1b2c3d`, then the web shows "1.0.0 (a1b2c3d)"; without one, "1.0.0"
- [x] Given a device text that is empty, over 120 characters or holds control characters, then what is sent passes the contract
- [x] Given the legal pages are not live, then no Terms or Privacy row shows, only the version
- [x] Given they are live, then both rows open `/terms` and `/privacy` (phone: on the API's address)

## Permissions

- [x] Given a tech on the phone, then Help opens, only split and offline are listed, and they can send feedback
- [x] Given a person who is a tech in A and owner of B, then the owner questions show
- [x] Given a person with no business on the phone, then Help opens without Send feedback
- [x] Given a tech with no owner business on the web, when they open `/settings/help`, then "use the phone app" shows, as on every owner page

The API's own checks (not a member, removed member, business A vs B) are B327's tests.

## Looks

- [x] Given a wide web window, then questions sit beside contact and About; given 390 px, then they stack with nothing cut off

## Out of scope

- The pages at `/terms` and `/privacy`: B325, which also turns the links on
- How do I send an estimate? on the phone: B485 (its estimate screens). Techs on the web: B423
- A reply address on feedback (#624: ids only), screenshots, a support inbox, live chat
