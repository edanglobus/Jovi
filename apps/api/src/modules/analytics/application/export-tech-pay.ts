// Excel file of one month's tech pay (F12, B235): the same lines and total getTechPay answers, so
// the file always matches the screen. Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
import { randomUUID } from "node:crypto";
import { type TechPay, type TechPayExport, XLSX_MIME_TYPE } from "@jovi/shared";
import type { AuditLog } from "../../../platform/audit";
import type { SheetCell, SheetPort, TechPayRepo } from "./ports";
import { dollars, MONEY_FORMAT } from "./sheet-cells";

const numberCells = (n: TechPay["total"]): SheetCell[] => [
  n.jobsDone,
  dollars(n.revenueCents),
  dollars(n.partsPaidBackCents),
  dollars(n.shareCents),
];

function sheetOf(pay: TechPay) {
  return {
    name: "Tech pay",
    columns: ["Technician", "Jobs", "Revenue", "Parts paid back", "Tech share"],
    rows: [
      ...pay.techs.map((t): SheetCell[] => [t.name ?? "Former tech", ...numberCells(t)]),
      ["Total", ...numberCells(pay.total)],
    ],
    formats: { Revenue: MONEY_FORMAT, "Parts paid back": MONEY_FORMAT, "Tech share": MONEY_FORMAT },
  };
}

export interface ExportTechPayDeps {
  techPay: TechPayRepo;
  sheets: SheetPort;
  audit: AuditLog;
}

/** null when the caller is not in the business (checked live). */
export const exportTechPay =
  (deps: ExportTechPayDeps) =>
  async (userId: string, businessId: string, month: string): Promise<TechPayExport | null> => {
    const pay = await deps.techPay.read(userId, businessId, month);
    if (pay === null) return null;

    const file = await deps.sheets.write({ sheets: [sheetOf(pay)] });

    // Only the tech count, no name or amount (8.6: an export is a sensitive action).
    await deps.audit.record({
      businessId,
      actorUserId: userId,
      action: "export.run",
      tableName: "analytics.monthly_stats",
      // The export changes no row: a new id names this one.
      rowId: randomUUID(),
      before: null,
      after: { techs: pay.techs.length },
      device: null,
    });

    return {
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      month: pay.month,
      techs: pay.techs.length,
      total: pay.total,
    };
  };
