# Acceptance: odd characters refused in the last inputs (B595, B602)

Each line becomes one test with the same words. Tests are written before code.
"An odd character" is any control character (also a tab or line break) or half a surrogate pair.

## Text the contract refuses

- [x] Given an odd character inside `street`, `unit`, `city`, `region` or `postalCode`, when `updateBusinessDetails` is parsed, then it fails on that part of `address`
- [x] Given the same inside the Google place's name or address, when `updateBusinessDetails` is parsed, then it fails on `googlePlace.name` or `googlePlace.address`
- [x] Given the same inside the text, when `suggestBusinessPlaces` or `suggestAddresses` is parsed, then it fails on `text`
- [x] Given the same inside the login name, when `logInWithPassword`, `requestPasswordReset` or `confirmPasswordReset` is parsed, then it fails on `name`
- [x] Given the same inside the name, when `saveFilters` is parsed, then it fails on `name`
- [x] Given the same inside the file name, when `startBusinessLogo` is parsed, then it fails on `fileName`
- [x] Given letters of other languages and whole emoji, when they are in any of these fields, then they pass
- [x] Given a tab or line break only at the ends, when any of these fields is parsed, then it passes trimmed
- [x] Given a null or blank unit, and a null place address, when `updateBusinessDetails` is parsed, then it still passes
- [x] Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved

## Old text is still read

- [x] Given a saved address, Google place, filter name or logo file name with an odd character, when an answer with it is parsed, then it passes

## What the apps send

- [x] Given an address with an odd character in each part, when its body is built, then every part is one clean line the contract accepts; a unit with nothing left is null
- [x] Given a needed address part of odd characters only, when the form is checked, then it says the part is missing
- [x] Given a business or address search with an odd character, when it is asked, then the text sent is clean; under 3 characters once clean, an emoji counting as one, nothing is asked
- [x] Given a saved or found Google place with an odd character, when its card is picked, then the place sent is clean
- [x] Given a Google answer whose name or address has an emoji where it is cut, when places are suggested, then the contract accepts each as an input; one with no name left is not offered
- [x] Given a login name with an odd character, when the person logs in, asks for a reset code or saves a new password, then the name sent is clean
- [x] Given a login name of odd characters only, when Log in or Email me a code is pressed, then nothing is sent and it says the name is missing
- [x] Given a tech whose saved name has an odd character, when filters with that tech are saved, then the name sent is clean and is the one the toggle shows
- [x] Given a logo file whose name has an odd character, when it is sent, then the file name is clean; with nothing left it is `logo`

## Phone business name (B602)

- [x] Given a business name with a tab or half an emoji inside, when Save is pressed on the phone, then the name sent is one clean line the contract accepts
- [x] Given a saved name with a tab and only the phone number changed, when Save is pressed, then the name is not sent
- [x] Given a name that is the saved one once clean, when Save is pressed, then nothing is sent

## Permissions

- [x] Given a caller without the action, when they send any of these texts clean, then the answer is as before (existing route tests stay green)

## Out of scope

- Cleaning text saved before this; any answer schema, table check or migration
- Passwords, tokens and codes: secrets, not text to clean
- Texts over their length limit (a long file name; a saved filter name over 60 with a long tech name)
