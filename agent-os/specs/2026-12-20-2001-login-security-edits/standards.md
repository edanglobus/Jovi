# Standards for this spec

- `mobile/features`, `mobile/components`, `mobile/ui-and-design`: thin screens, logic in hooks
  and plain `.ts`, `@jovi/ui` only (`Notice` gets a tone there), built from `design/`
- `global/constants-and-text`: every word through `t()`
- `global/errors`: one neutral `login_failed` message; `global/logging`: no password, code or
  email in logs
- `security/input-and-data`: passwords and codes stay in screen memory
- `api/http-contract`: calls typed from the B37 contract (`api.call`), no new route
- `testing/tdd`: one test per acceptance line, same words, seen failing first
- `global/naming`: glossary words (login email, username, log out)
