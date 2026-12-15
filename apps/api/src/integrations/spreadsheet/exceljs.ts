// ExcelJS adapter of SpreadsheetWriter: builds the .xlsx in memory, no file on disk.
import ExcelJS from "exceljs";
import type { SpreadsheetWriter } from "./port";

export function createExcelJsSpreadsheetWriter(): SpreadsheetWriter {
  return {
    async write(workbook) {
      const book = new ExcelJS.Workbook();
      for (const sheet of workbook.sheets) {
        const page = book.addWorksheet(sheet.name);
        page.columns = sheet.columns.map((header) => ({
          header,
          width: Math.max(header.length + 2, 12),
          style: sheet.formats?.[header] ? { numFmt: sheet.formats[header] } : {},
        }));
        page.getRow(1).font = { bold: true };
        page.addRows(sheet.rows);
      }
      return new Uint8Array(await book.xlsx.writeBuffer());
    },
  };
}
