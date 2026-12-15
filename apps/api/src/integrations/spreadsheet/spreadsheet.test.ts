// The ExcelJS adapter writes a real .xlsx: read it back and check sheets, cells and formats.
// Spec: agent-os/specs/2026-12-15-0200-history-export
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createFakeSpreadsheetWriter, createSpreadsheetWriter } from "./index";

const workbook = {
  sheets: [
    {
      name: "Jobs",
      columns: ["Date", "Customer", "Amount"],
      rows: [
        ["2026-11-30 21:30", "Maria Lopez", 300.25],
        ["2026-11-29 10:00", null, null],
      ],
      formats: { Amount: "#,##0.00" },
    },
    { name: "Summary", columns: ["Business", "Jobs"], rows: [] },
  ],
};

describe("spreadsheet writer", () => {
  it("given a workbook, when the real writer builds it, then the xlsx holds the sheets, header, cells and the amount format", async () => {
    const bytes = await createSpreadsheetWriter().write(workbook);

    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes.slice().buffer as ExcelJS.Buffer);
    const jobs = book.getWorksheet("Jobs");
    expect(book.worksheets.map((s) => s.name)).toEqual(["Jobs", "Summary"]);
    expect(jobs?.getRow(1).values).toEqual([undefined, "Date", "Customer", "Amount"]);
    expect(jobs?.getCell("C2").value).toBe(300.25);
    expect(jobs?.getCell("C2").numFmt).toBe("#,##0.00");
    expect(jobs?.getCell("B3").value).toBeNull();
    expect(book.getWorksheet("Summary")?.rowCount).toBe(1);
  });

  it("given a cell that starts with =, when the real writer builds it, then it is plain text, never a formula", async () => {
    const risky = '=HYPERLINK("https://evil.example","Click")';
    const bytes = await createSpreadsheetWriter().write({
      sheets: [{ name: "Jobs", columns: ["Customer"], rows: [[risky]] }],
    });

    const book = new ExcelJS.Workbook();
    await book.xlsx.load(bytes.slice().buffer as ExcelJS.Buffer);
    const cell = book.getWorksheet("Jobs")?.getCell("A2");
    expect(cell?.type).toBe(ExcelJS.ValueType.String);
    expect(cell?.value).toBe(risky);
    expect(cell?.formula).toBeUndefined();
  });

  it("given a workbook, when the fake builds it, then it keeps a copy and answers bytes", async () => {
    const fake = createFakeSpreadsheetWriter();

    const bytes = await fake.write(workbook);

    expect(fake.built).toEqual([workbook]);
    expect(bytes.length).toBeGreaterThan(0);
  });
});
