# Standards that apply

- `web/app.md`: the app shows, the API decides; logic in plain `.ts`, DOM tests in `*.dom.test.tsx`
- `global/reuse.md`: shared code moves down to `@jovi/shared`, never sideways from `apps/mobile`
- `global/encapsulation.md`: `Drawer`, `Segmented`, `Input`, `Dialog` from `@jovi/ui/web`
- `database/money-and-time.md`: whole cents, no sums of the split in the app
- `api/http-contract.md`: one `Idempotency-Key` per action, kept for a retry
- `security/permissions.md`: check actions, not roles; the API checks every call
- `global/constants-and-text.md`: every word through `t()`; words fit any service business
- `testing/tdd.md`: phone tests don't change
