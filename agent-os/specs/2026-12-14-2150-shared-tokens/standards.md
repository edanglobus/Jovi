# Standards for B96

- `global/constants-and-text.md`: one home per value; tokens now in `@jovi/shared` (update it)
- `global/reuse.md`: shared code moves down to `@jovi/shared` (update "tokens -> packages/ui")
- `web/app.md`: tokens only, API decides, config from `/config.json` (update the B96 note)
- `mobile/ui-and-design.md`: no raw colors; tokens still imported from `@jovi/ui` in the phone app
- `api/http-contract.md`: the typed client (`createApiClient`) for every call
- `testing/*`: tests next to code, Given/When/Then names
- ADR 0016 (owner web is its own app, shared tokens and client)
