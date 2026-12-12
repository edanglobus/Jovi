# Money and Time

- Money is `bigint` cents in the DB and `Cents` in TS. Never floats. Helpers in `@jovi/shared`
- Round once, at the edge where a person typed dollars (`toCents`)
- Times are `timestamptz` in UTC. Show them in the business's time zone
- The ledger is append-only. A fix is a new entry, never an update. Balance = sum of entries
