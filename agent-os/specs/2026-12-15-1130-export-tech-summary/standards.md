# Standards for this spec

- `standards/api/modules.md` (analytics reads jobs only through its door), `integrations.md` (spreadsheet port unchanged)
- `standards/database/money-and-time.md` (integer cents, dollars only in the cell)
- `standards/global/naming.md`, `encapsulation.md`, `reuse.md` (`dollars`, `MONEY_FORMAT` from `sheet-cells.ts`)
- `standards/security/permissions.md` (tech sees own only, via the list)
- `standards/testing/tdd.md`, `permission-matrix.md`
- ADR 0010 (money per business, never added across)
- Pattern: B27 spec `agent-os/specs/2026-12-15-0200-history-export`
