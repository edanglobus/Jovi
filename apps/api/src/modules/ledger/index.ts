// Module: ledger. Money split, balances, settlements. Append-only. Publishes: SettlementClosed.
// This file is the only public door into the module. Other modules import from here only.
import type { Hono } from "hono";
import type { Db } from "../../platform/db";
import type { AppEnv } from "../../platform/http";
import { createClosePreviewRepo } from "./adapters/db/close-preview.repo";
import { createLedgerRepo } from "./adapters/db/ledger.repo";
import { createSettlementsRepo } from "./adapters/db/settlements.repo";
import {
  type ClosePreviewRouteDeps,
  mountClosePreviewRoutes,
} from "./adapters/http/close-preview.routes";
import {
  type LedgerRouteDeps,
  mountLedgerRoutes as mountLines,
} from "./adapters/http/ledger.routes";
import {
  mountSettlementRoutes,
  type SettlementRouteDeps,
} from "./adapters/http/settlements.routes";
import { listLedgerEntries } from "./application/list-entries";
import { previewClose } from "./application/preview-close";
import { closeSettlement, listSettlements } from "./application/settlements";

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

/** Balances, lines, settlements and the close split preview. */
export function mountLedgerRoutes(
  app: Hono<AppEnv>,
  deps: LedgerRouteDeps & SettlementRouteDeps & ClosePreviewRouteDeps,
) {
  mountLines(app, deps);
  mountSettlementRoutes(app, deps);
  mountClosePreviewRoutes(app, deps);
}

export function createLedgerModule(deps: { db: Db }) {
  const ledger = createLedgerRepo(deps.db);
  const settlements = createSettlementsRepo(deps.db);
  return {
    ledger,
    listLedgerEntries: listLedgerEntries({ ledger }),
    settlements,
    closeSettlement: closeSettlement({ settlements }),
    listSettlements: listSettlements({ settlements }),
    previewClose: previewClose({ previews: createClosePreviewRepo(deps.db) }),
  };
}
