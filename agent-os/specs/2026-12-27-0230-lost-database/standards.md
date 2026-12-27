# Standards for a lost database connection

- `global/errors.md`: mapped once in `platform/db`, one log line at the edge, 5xx words stay hidden
- `api/http-contract.md`: common codes, once-only writes, a 503 page and not JSON
- `testing/tdd.md`, `testing/test-types.md`: the real connection loss is a `.db.test.ts`
