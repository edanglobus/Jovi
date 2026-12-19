// Excel file of one month's tech pay (F12, B235): the same lines and total getTechPay answers, so
// the file always matches the screen. Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay
import { type TechPay, type TechPayExport, XLSX_MIME_TYPE } from "@jovi/shared";
import type { SheetCell, SheetPort, TechPayRepo } from "./ports";
import { dollars, MONEY_FORMAT } from "./sheet-cells";

/** The name cell of a person erased from the business (B232); same word as the screens (B283). */
const REMOVED_PERSON = "Removed person";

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
      ...pay.techs.map((t): SheetCell[] => [t.name ?? REMOVED_PERSON, ...numberCells(t)]),
      ["Total", ...numberCells(pay.total)],
    ],
    formats: { Revenue: MONEY_FORMAT, "Parts paid back": MONEY_FORMAT, "Tech share": MONEY_FORMAT },
  };
}

export interface ExportTechPayDeps {
  techPay: TechPayRepo;
  sheets: SheetPort;
}

/** null when the caller is not in the business (checked live). */
export const exportTechPay =
  (deps: ExportTechPayDeps) =>
  async (userId: string, businessId: string, month: string): Promise<TechPayExport | null> => {
    const pay = await deps.techPay.read(userId, businessId, month);
    if (pay === null) return null;

    // Before the file: the database checks export.run live (42501 when removed since the token)
    // and keeps the audit row, only the tech count (8.6: an export is a sensitive action).
    await deps.techPay.recordExport(userId, businessId, pay.techs.length);

    const file = await deps.sheets.write({ sheets: [sheetOf(pay)] });

    return {
      fileBase64: Buffer.from(file).toString("base64"),
      mimeType: XLSX_MIME_TYPE,
      month: pay.month,
      techs: pay.techs.length,
      total: pay.total,
    };
  };
