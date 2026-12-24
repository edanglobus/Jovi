# Standards that apply

- `mobile/features.md`, `apps/mobile/AGENTS.md`: rules in plain `.ts`, thin hooks, other features through their door
- `global/reuse.md`: `openTarget`, `pastJobRoute`, `whoTakesItRoute` and `orRefused` exist; no second rule
- `security/permissions.md`: check actions in the notice's own business, never roles; the API decides
- `global/errors.md`: a refusal is an answer, other failures stay errors
- `testing/tdd.md`: red first, one test per acceptance line, same words
