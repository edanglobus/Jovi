# Standards that apply

- `database/migrations.md`: one new file, merged ones untouched; a drop is named in the PR
- `database/rls.md`: a table with no `business_id` is a named exception, RLS on, no policy, no grant
- `database/money-and-time.md`: a closed job's money changes only by a correction
- `database/audit-and-delete.md`: the audit rows of the four doors stay the same
- `security/permissions.md`: least rights; every new function granted to no one
- `global/encapsulation.md`, `global/reuse.md`: the mark is in `platform`, so no module reads another's table
- `global/comments.md`, `global/naming.md`
- `testing/tdd.md`, `testing/permission-matrix.md`: forged settings run as the owner, not only as `service_role`
