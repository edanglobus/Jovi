# Acceptance: the phone app starts on a real iPhone (Intl on Hermes)

- [x] Given only the `Intl` Hermes has, when the phone's words are loaded and a plural is asked, then they work
- [x] Given English and Hebrew, when a count is given, then the plural form is the language's own
- [x] Given a language with no plural rule, when a translator is made, then it throws and names the language
- [x] Given the phone app, ui and shared code, when it is scanned, then it uses no `Intl` service or option the phones lack
- [x] Given a zone with no short name ("GMT+2"), when the picked time is shown, then the whole name shows

## Permissions

None: no route, table or role is touched.

## Out of scope

- Running the app in Hermes in CI
- What the `node_modules` packages use: today's iPhone bundle was searched by hand, nothing found
