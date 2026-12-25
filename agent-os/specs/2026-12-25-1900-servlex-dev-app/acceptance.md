# Acceptance: a separate test app, "Servlex Dev"

Tests: `scripts/phone-app-variant.test.mjs`, which asks Expo itself for the final config.

- [x] Given `APP_VARIANT` is `dev`, when Expo reads the app config, then the name is "Servlex Dev", both ids are `app.jovi.mobile.dev` and every icon is a dev icon that exists, but for the one-color Android icon both share
- [x] Given `APP_VARIANT` is not set, when Expo reads the app config, then it is the dev app
- [x] Given `APP_VARIANT` is `store`, when Expo reads the app config, then name, ids and icons are those of `app.json`
- [x] Given `APP_VARIANT` is another word, when Expo reads the app config, then it fails and names the variable
- [x] Given either variant, then everything but name, ids and icons is the same
- [x] Given `eas.json`, then only `production` is the `store` variant, and `testflight` is a store-signed dev app with the `preview` values and its own build numbers
- [x] Given the app config, then it says that only exempt encryption is used

## Out of scope

- The id of the store app (open until the name is final)
