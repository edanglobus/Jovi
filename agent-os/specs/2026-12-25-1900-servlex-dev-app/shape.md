# Shape: a separate test app, "Servlex Dev" (B630)

Edan said yes on 2026-12-24 to a test app of its own, and on 2026-12-25 asked to test it on an iPhone with
a second tester. A test build must sit beside the future store app, and must not use up its id.

- **Two variants of one app.** `APP_VARIANT` in an `eas.json` profile picks one: `dev` or `store`
- **`app.json` stays the store app.** `app.config.ts` changes only what differs for `dev`: name
  ("Servlex Dev"), id (`app.jovi.mobile.dev` on both systems) and icons (dark, yellow dot)
- **Not set means `dev`.** A forgotten variable gives a test app, never the store app. Another word fails
- **`testflight` profile**: a store-signed iPhone build with the dev values, sent to TestFlight. `preview` stays the
  build from a link, which needs each iPhone registered first
- **Export compliance**: the app only uses standard encryption (HTTPS and the phone's own secure store), so
  `usesNonExemptEncryption` is false and Apple doesn't ask at every build

## Still open on purpose

- The store app's id. `app.jovi.mobile` is a placeholder until the product name is final: an id can't change
  after the first release. No profile but `production` uses it, and nobody has built that
- Both apps open `jovi://` links. With both on one iPhone, either may open. No store app exists yet, so this is
  settled with verified https links (B315)

## Out of scope

Sending from CI (needs the App Store Connect app id, which exists after the first build), push on dev (B326).
