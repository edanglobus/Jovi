# Standards that apply

- `web/app.md`: the app shows, the API decides; new code loads with its section, `en.ts` is in the first load
- `global/reuse.md`: one invite form for Team and setup; the share choice moves down to `ui`, no second copy
- `global/encapsulation.md`: `ui` imports no feature; panel parts only from `@jovi/ui/web`
- `security/permissions.md`: `team.manage` in the shown business; the API checks every call
- `global/logging.md`: the join link, phone and email are never logged; the link stays in memory
- `global/constants-and-text.md`: every word through `t()`; `PRODUCT_NAME`, `INVITE_DAYS`, never typed again
- `testing/tdd.md`, `testing/permission-matrix.md`: only the old lines listed in `shape.md` change
