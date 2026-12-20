# Standards for B276

- `web/app.md`: logic in plain `.ts` (`device-id.ts`), feature behind `index.ts`; add the one
  `localStorage` exception (device id only) next to the session rule
- `security/secrets.md`, `security/input-and-data.md`: the id is no secret and no personal data;
  never logged; session tokens still never in `localStorage`
- `global/logging.md`: one constant warn line with the error's name (`console.warn` allowed)
- `global/encapsulation.md`, `global/reuse.md`: mirror the phone's `createDeviceId` shape; the
  contract's `deviceId` is already in `@jovi/shared`
- `testing/tdd.md`, `test-types.md`: stub storage, Given/When/Then names, tests next to code
- Earlier specs: B262 `../2026-12-18-2330-new-device-login/`, B44
  `../2026-12-19-0731-phone-password-login/`, B134 `../2026-12-19-0730-web-password-login/`,
  B118 `../2026-12-15-0135-web-stay-logged-in/`
