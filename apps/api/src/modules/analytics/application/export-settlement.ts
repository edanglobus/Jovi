// Excel export of one closed settlement (F12, B71): its jobs, its moves and its total. The
// database decides who may read it and which customer names show; this only lays it out.
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive, audit door: 2026-12-19-0026-export-audit-door
import { type SettlementExport, XLSX_MIME_TYPE } from "@jovi/shared";
import { AppError } from "../../../platform/errors";
import type { SettlementExportRepo, SettlementForExport, SheetCell, SheetPort } from "./ports";
import {
  dollars,
  hasTax,
  localTime,
  MONEY_FORMAT,
  REMOVED_PERSON,
  taxColumns,
} from "./sheet-cells";

const kindWords: Record<SettlementForExport["moves"][number]["kind"], string> = {
  job: "Job",
  correction: "Correction",
};

function sheetsOf(read: SettlementForExport) {
  const zone = read.timeZone;
  const tax = taxColumns(hasTax(read.jobs));
  const jobs = {
    name: "Jobs",
    columns: ["Closed", "Job type", "Customer", "Amount", ...tax.columns, "Tech move"],
    rows: read.jobs.map((j): SheetCell[] => [
      j.closedAt === null ? null : localTime(j.closedAt, zone),
      j.jobType,
      j.customerName,
      j.amountCents === null ? null : dollars(j.amountCents),
      ...tax.cells(j),
      dollars(j.moveCents),
    ]),
    formats: { Amount: MONEY_FORMAT, ...tax.formats, "Tech move": MONEY_FORMAT },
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
        read.techName ?? REMOVED_PERSON,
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
}

/** The read's live "not a member" (removed since the token) is the same as not found. */
async function readOrNull<T>(read: () => Promise<T | null>): Promise<T | null> {
  try {
    return await read();
  } catch (error) {
    if (error instanceof AppError && error.code === "permission_denied") return null;
    throw error;
  }
}

/**
 * null when the caller may not see the settlement. The audit door's 42501 after a good read (the
 * export right removed live) stays permission_denied (403). Writes no ledger, settlement or job row.
 */
export const exportSettlement =
  (deps: ExportSettlementDeps) =>
  async (
    userId: string,
    businessId: string,
    settlementId: string,
  ): Promise<SettlementExport | null> => {
    const read = await readOrNull(() => deps.settlements.read(userId, businessId, settlementId));
    if (read === null) return null;

    // Before the file: the database checks the export right live (42501 when removed since the
    // token) and keeps the audit row, only the job count (ADR 0011).
    await deps.settlements.recordExport(userId, businessId, settlementId, read.jobs.length);

    const file = await deps.sheets.write({ sheets: sheetsOf(read) });

    return {
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      settlement: read.settlement,
      jobs: read.jobs.length,
    };
  };
