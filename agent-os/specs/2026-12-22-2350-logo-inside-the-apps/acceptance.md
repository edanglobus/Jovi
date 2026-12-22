# Acceptance: the logo inside both apps

Each line becomes one test with the same words.

- [x] Given the web's Logo, open or collapsed, then the icon is silent and the word is read once
- [x] Given the phone's Logo with collapsed, then only the icon shows and a screen reader hears the name once
- [x] Given the sidebar, open or collapsed, then the app icon heads it
- [x] Given the phone's start screen in app.json, then it shows the app icon on the color of the loading screen
- [x] Given the page shown when the web app can't start, then the logo heads it

Looked at, no test (pictures only): web log in, sidebar open and collapsed, and the logo beside the
menu button on a phone window, in the real app. Not looked at on a real phone yet: the start,
loading and crash screens, and the icon on Today.

## Out of scope

- The home screen icon in Expo Go: it needs a real build
- The invitation page (its redesign brings the logo)
