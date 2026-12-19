# Standards for this spec

- `mobile/features`, `mobile/components`, `mobile/ui-and-design`: thin screens, logic in hooks
  and plain `.ts`, `@jovi/ui` only, built from `design/`
- `global/constants-and-text`: every word through `t()`
- `global/config`: the flag default lives in the phone's config read, nothing else reads env
- `global/errors`: one neutral `login_failed` message; `global/logging`: no password, name or
  device id in logs
- `security/input-and-data`, `security/secrets`: the password stays in screen memory; device id
  in secure storage, no hardware id
- `api/http-contract`: calls typed from the B37 contract (`api.call`), no new route
- `testing/tdd`: one test per acceptance line, same words, seen failing first
- `global/naming`: glossary words (log in, login email, username)
