// Excel export of one closed settlement (F12, B71): its jobs, its moves and its total. The
// database decides who may read it and which customer names show; this only lays it out.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive
import { type SettlementExport, XLSX_MIME_TYPE } from "@jovi/shared";
import type { AuditLog } from "../../../platform/audit";
import type { SettlementExportRepo, SettlementForExport, SheetCell, SheetPort } from "./ports";
import { dollars, localTime, MONEY_FORMAT } from "./sheet-cells";

const kindWords: Record<SettlementForExport["moves"][number]["kind"], string> = {
  job: "Job",
  correction: "Correction",
};

function sheetsOf(read: SettlementForExport) {
  const zone = read.timeZone;
  const jobs = {
    name: "Jobs",
    columns: ["Closed", "Job type", "Customer", "Amount", "Tech move"],
    rows: read.jobs.map((j): SheetCell[] => [
      j.closedAt === null ? null : localTime(j.closedAt, zone),
      j.jobType,
      j.customerName,
      j.amountCents === null ? null : dollars(j.amountCents),
      dollars(j.moveCents),
    ]),
    formats: { Amount: MONEY_FORMAT, "Tech move": MONEY_FORMAT },
  };
  const moves = {
    name: "Moves",
    columns: ["Date", "Kind", "Job type", "Amount"],
    rows: read.moves.map((m): SheetCell[] => [
      localTime(m.createdAt, zone),
      kindWords[m.kind],
      m.jobType,
      dollars(m.cents),
    ]),
    formats: { Amount: MONEY_FORMAT },
  };
  const summary = {
    name: "Summary",
    columns: ["Tech", "Closed at", "Moves", "Jobs", "Total"],
    rows: [
      [
        read.techName,
        localTime(read.settlement.closedAt, zone),
        read.moves.length,
        read.jobs.length,
        dollars(read.settlement.amountCents),
      ],
    ],
    formats: { Total: MONEY_FORMAT },
  };
  return [jobs, moves, summary];
}

export interface ExportSettlementDeps {
  settlements: SettlementExportRepo;
  sheets: SheetPort;
  audit: AuditLog;
}

/** null when the caller may not see the settlement. Writes no ledger, settlement or job row. */
export const exportSettlement =
  (deps: ExportSettlementDeps) =>
  async (
    userId: string,
    businessId: string,
    settlementId: string,
  ): Promise<SettlementExport | null> => {
    const read = await deps.settlements.read(userId, businessId, settlementId);
    if (read === null) return null;

    const file = await deps.sheets.write({ sheets: sheetsOf(read) });

    // Only the job count, no personal value (the only shape audit.record_export takes).
    await deps.audit.record({
      businessId,
      actorUserId: userId,
      action: "export.run",
      tableName: "ledger.settlements",
      // The settlement exported, so the log says which one.
      rowId: settlementId,
      before: null,
      after: { jobs: read.jobs.length },
      device: null,
    });

    return {
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      settlement: read.settlement,
      jobs: read.jobs.length,
    };
  };
