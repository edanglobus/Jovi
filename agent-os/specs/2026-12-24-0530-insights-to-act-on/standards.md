# Standards that apply

- `api/http-contract.md`: contract first, add only
- `api/modules.md`, `global/encapsulation.md`: rules in `domain/`, other modules through their database doors
- `database/rls.md`, `security/permissions.md`: one business, live checks, actions not roles
- `database/migrations.md`: a new file, functions only, revoke from every role first
- `database/money-and-time.md`: integer cents, days in the business time zone
- `web/app.md`: thin routes, page states, one door per feature
- `global/reuse.md`, `global/constants-and-text.md`: parts in `@jovi/ui/web`, words in i18n
- `testing/tdd.md`
