# Standards that apply

- `mobile/features.md`, `apps/mobile/AGENTS.md`: rules in plain `.ts`, thin hooks, other features through their door, push only through `PushDevice`, native modules load lazily
- `api/integrations.md`: vendor behind a port with a fake
- `global/reuse.md`: one rule for what a notice opens
- `security/input-and-data.md`, `security/permissions.md`: push data is untrusted, the API decides
- `global/errors.md`, `global/logging.md`: no swallowed errors, no ids, text or tokens in logs
- `testing/tdd.md`: red first, one test per acceptance line, same words
