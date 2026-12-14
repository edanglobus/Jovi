// Module: ledger. Money split, balances, settlements. Append-only. Publishes: SettlementClosed.
// This file is the only public door into the module. Other modules import from here only.
import type { Db } from "../../platform/db";
import { createLedgerRepo } from "./adapters/db/ledger.repo";
import { mountLedgerRoutes } from "./adapters/http/ledger.routes";
import { listLedgerEntries } from "./application/list-entries";

export {
  balanceChange,
  type JobSplit,
  type PartCost,
  type Party,
  pickSplitPercent,
  type SplitError,
  type SplitInput,
  splitJob,
  splitPartLines,
} from "./domain/split";
export { mountLedgerRoutes };

export function createLedgerModule(deps: { db: Db }) {
  const ledger = createLedgerRepo(deps.db);
  return { ledger, listLedgerEntries: listLedgerEntries({ ledger }) };
}
