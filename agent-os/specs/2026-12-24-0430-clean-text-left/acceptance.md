# Acceptance: odd characters refused in the texts left (B571)

Each line becomes one test with the same words. Tests are written before code.

## Text the contract refuses

- [x] Given a control character other than a tab or line break, or half a surrogate pair, in the reason, when `handBackJob` or `correctJobAmount` is parsed, then it fails on `reason`
- [x] Given the same in the note, when `createFixRequest`, or an estimate or invoice create or edit is parsed, then it fails on `note`
- [x] Given the same in the text, when `sendFeedback` is parsed, then it fails on `text`
- [x] Given a reason, note or feedback text with tabs, `\n`, `\r\n` and `\r`, when it is parsed, then it passes and every line break is `\n`
- [x] Given any control character or half a surrogate pair inside an estimate or invoice line's text, when it is parsed, then it fails on `lines.0.text`
- [x] Given the same inside `screen` or `device`, when `sendFeedback` is parsed, then it fails on that field
- [x] Given the same inside a name, when `createBusiness`, `updateBusinessDetails`, `createInvite` or `signUp` is parsed, then it fails on `name`
- [x] Given letters of other languages and whole emoji, when they are in any of these fields, then they pass
- [x] Given a blank hand-back or correction reason, when it is parsed, then it still fails; a null, left out or empty fix request note still passes
- [x] Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved

## Old text is still read

- [x] Given a saved fix request note, estimate, invoice, business name, invite name or member name with a control character or half an emoji, when an answer with it is parsed, then it passes

## What the apps send

- [x] Given a hand-back reason, correction reason or fix request note with an invisible control character or half an emoji, when the app builds the body, then it is gone, the lines stay and the contract accepts it
- [x] Given a hand-back note or correction reason of control characters only, when it is typed, then it counts as blank; such a fix request note is sent as null
- [x] Given an ask whose saved note holds a control character or half an emoji, when the owner accepts and pays, then the reason sent is clean; with nothing left it is the ask's reason words
- [x] Given an ask whose note is over 300 characters with an emoji where it is cut, when the owner accepts and pays, then the contract accepts the reason
- [x] Given a saved estimate or invoice with a tab or half an emoji in a line or the note, when its form is saved, then the body is clean and the contract accepts it
- [x] Given a priced line of control characters only, when the form is checked, then it is dropped; with a price it says the text is missing
- [x] Given a feedback text or device with half an emoji, also where the device is cut, when it is sent, then the contract accepts it
- [x] Given a business, invite or sign up name with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts
- [x] Given such a name of control characters only, when the form is checked, then it says the name is missing

## Permissions

- [x] Given a caller without the action, when they send any of these texts clean, then the answer is as before (existing route tests stay green)

## Out of scope

- Same hole in texts the backlog row does not name: business address parts, Google place name and address, place and address search text, login name at log in and password reset, saved filter name, logo file name
- Cleaning text saved before this
- Any answer schema, table check or migration
