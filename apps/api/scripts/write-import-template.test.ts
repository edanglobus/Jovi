// The template the web gives away (B856) must always come in whole. The committed file is read as an
// owner would send it. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs. Rows are made up.
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createSpreadsheetReader } from "../src/integrations/spreadsheet";
import { importPicture } from "../src/modules/jobs/domain/import-picture";

const TEMPLATE = new URL("../../web/public/servlex-past-jobs.xlsx", import.meta.url);
const facts = { today: "2026-12-27", team: [], jobTypes: [], knownPhones: [], saved: [] };

async function pictureOf(bytes: Uint8Array) {
  const read = await createSpreadsheetReader().read(bytes, { rows: 5000 });
  if (!read.ok) throw new Error(read.problem);
  return importPicture({ fileName: "Past jobs.xlsx", sheets: read.sheets, choices: {}, facts });
}

describe("the template", () => {
  it("Given the template filled in, then every column finds its place, every row comes in and the money adds up", async () => {
    const book = new ExcelJS.Workbook();
    await book.xlsx.load(readFileSync(TEMPLATE) as unknown as ExcelJS.Buffer);
    const sheet = book.getWorksheet("Past jobs");
    sheet?.addRow([
      new Date("2025-03-14"),
      "Nina North",
      "(555) 222-0101",
      "88 Elm St",
      "Rekey",
      240,
      150,
      40,
      "Dani",
      70,
      130,
      "Gate code 5",
    ]);
    sheet?.addRow(["03/20/2025", "", "", "7 Cedar Ct", "", 100]);
    const { picture, jobs } = await pictureOf(new Uint8Array(await book.xlsx.writeBuffer()));

    expect(Object.fromEntries(picture.columns.map((one) => [one.header, one.kind]))).toEqual({
      Date: "date",
      Customer: "customer",
      Phone: "phone",
      Address: "address",
      "Job type": "job_type",
      "Price charged": "amount",
      "Price quoted": "quoted",
      Parts: "parts",
      Tech: "tech",
      "Tech's pay": "tech_pay",
      "What you kept": "kept",
      Notes: "notes",
    });
    expect(picture).toMatchObject({ rows: 2, problem: null, leftOut: [] });
    expect(jobs).toMatchObject([
      { day: "2025-03-14", amountCents: 24_000, keptCents: 13_000, notes: "Gate code 5" },
      { day: "2025-03-20", amountCents: 10_000, keptCents: null, notes: null },
    ]);
  });

  it("Given the template with nothing in it, then no job comes in", async () => {
    const { picture } = await pictureOf(new Uint8Array(readFileSync(TEMPLATE)));
    expect(picture.check).toBeNull();
  });
});
