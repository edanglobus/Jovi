// Module: ledger. Money split, balances, settlements. Append-only. Publishes: SettlementClosed.
// This file is the only public door into the module. Other modules import from here only.
import type { Hono } from "hono";
import type { Db } from "../../platform/db";
import type { AppEnv } from "../../platform/http";
import type { OutboxDeliverer } from "../../platform/outbox";
import { createClosePreviewRepo } from "./adapters/db/close-preview.repo";
import { createFixRequestsRepo } from "./adapters/db/fix-requests.repo";
import { createJobsToSettleRepo } from "./adapters/db/jobs-to-settle.repo";
import { createLedgerRepo } from "./adapters/db/ledger.repo";
import { createSettlementsRepo } from "./adapters/db/settlements.repo";
import {
  type ClosePreviewRouteDeps,
  mountClosePreviewRoutes,
} from "./adapters/http/close-preview.routes";
import {
  type FixRequestRouteDeps,
  mountFixRequestRoutes,
} from "./adapters/http/fix-requests.routes";
import {
  type JobsToSettleRouteDeps,
  mountJobsToSettleRoutes,
} from "./adapters/http/jobs-to-settle.routes";
import {
  type LedgerRouteDeps,
  mountLedgerRoutes as mountLines,
} from "./adapters/http/ledger.routes";
import {
  mountSettlementRoutes,
  type SettlementRouteDeps,
} from "./adapters/http/settlements.routes";
import { askFix, getJobLine, listFixRequests } from "./application/fix-requests";
import { listLedgerEntries } from "./application/list-entries";
import { previewClose } from "./application/preview-close";
import { closeSettlement, listSettlements } from "./application/settlements";

// The split rule itself lives in @jovi/shared (B474); callers in the API still take it from here.
export {
  type JobSplit,
  type Party,
  type SplitError,
  type SplitInput,
  splitJob,
} from "@jovi/shared";
export {
  balanceChange,
  type CloseSplit,
  keptParts,
  type PartCost,
  percentOf,
  pickSplitPercent,
  type SplitView,
  splitClose,
  splitPartLines,
  splitQuote,
} from "./domain/split";

/** Balances, lines, jobs to settle, settlements, the close split preview and asks for a fix. */
export function mountLedgerRoutes(
  app: Hono<AppEnv>,
  deps: LedgerRouteDeps &
    JobsToSettleRouteDeps &
    SettlementRouteDeps &
    ClosePreviewRouteDeps &
    FixRequestRouteDeps,
) {
  mountJobsToSettleRoutes(app, deps);
  mountLines(app, deps);
  mountSettlementRoutes(app, deps);
  mountClosePreviewRoutes(app, deps);
  mountFixRequestRoutes(app, deps);
}

export function createLedgerModule(deps: { db: Db; outbox: Pick<OutboxDeliverer, "deliverDue"> }) {
  const ledger = createLedgerRepo(deps.db);
  const settlements = createSettlementsRepo(deps.db);
  const fixRequests = createFixRequestsRepo(deps.db);
  return {
    ledger,
    jobsToSettle: createJobsToSettleRepo(deps.db),
    listLedgerEntries: listLedgerEntries({ ledger }),
    settlements,
    closeSettlement: closeSettlement({ settlements, outbox: deps.outbox }),
    listSettlements: listSettlements({ settlements }),
    previewClose: previewClose({ previews: createClosePreviewRepo(deps.db) }),
    getJobLine: getJobLine({ fixRequests }),
    askFix: askFix({ fixRequests, outbox: deps.outbox }),
    listFixRequests: listFixRequests({ fixRequests }),
  };
}
