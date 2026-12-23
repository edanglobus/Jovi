# Standards that apply

- `api/http-contract.md`: contract first, add only; `api/modules.md`, `api/events.md`: queue, doors
- `security/permissions.md`, `database/rls.md`: actions checked live, one business, 404 for hidden rows
- `security/input-and-data.md`: nothing personal in notices, queue items or logs; erase covers new columns
- `database/migrations.md`: replaced functions start from their newest text, keep grants
- `global/reuse.md`, `global/encapsulation.md`, `global/naming.md`, `testing/tdd.md`
- ADR 0010 (many businesses), 0011 (audit, erase), 0014 (caller role), 0018 (cron and queue), 0023 (techs)
