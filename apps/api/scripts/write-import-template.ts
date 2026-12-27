// `pnpm --filter @jovi/api import-template`: writes the template of past jobs the web gives away
// (B856). A test reads the committed file back and checks that every column finds its place.
import { writeFileSync } from "node:fs";
import { PRODUCT_NAME } from "@jovi/shared";
import ExcelJS from "exceljs";

const DATE = "mm/dd/yyyy";
const MONEY = '"$"#,##0.00';
/** Text, so Excel never turns a phone number into 5.55E+09. */
const TEXT = "@";

const COLUMNS = [
  {
    name: "Date",
    width: 13,
    format: DATE,
    needed: "Yes",
    what: "The day the job was done. One in every row",
    example: "03/14/2025",
  },
  {
    name: "Customer",
    width: 24,
    format: TEXT,
    needed: "One of these four",
    what: "The customer's name",
    example: "Maria Lopez",
  },
  {
    name: "Phone",
    width: 18,
    format: TEXT,
    needed: "One of these four",
    what: "With a phone number the customer is added to Customers",
    example: "(305) 555-0142",
  },
  {
    name: "Address",
    width: 34,
    format: TEXT,
    needed: "One of these four",
    what: "Where the job was",
    example: "88 Elm St, Miami, FL 33101",
  },
  {
    name: "Job type",
    width: 20,
    format: TEXT,
    needed: "One of these four",
    what: "What the job was, in your words",
    example: "Rekey",
  },
  {
    name: "Price charged",
    width: 15,
    format: MONEY,
    needed: "Yes",
    what: "What the customer paid, without tax",
    example: "240",
  },
  {
    name: "Price quoted",
    width: 14,
    format: MONEY,
    needed: "No",
    what: "The price told before the job",
    example: "150",
  },
  {
    name: "Parts",
    width: 11,
    format: MONEY,
    needed: "No",
    what: "What the parts cost",
    example: "40",
  },
  { name: "Tech", width: 16, format: TEXT, needed: "No", what: "Who did the job", example: "Dani" },
  {
    name: "Tech's pay",
    width: 12,
    format: MONEY,
    needed: "No",
    what: "What the tech got for the job",
    example: "70",
  },
  {
    name: "What you kept",
    width: 15,
    format: MONEY,
    needed: "No",
    what: "Price charged, less parts, less tech's pay",
    example: "130",
  },
  {
    name: "Notes",
    width: 36,
    format: TEXT,
    needed: "No",
    what: "Anything else",
    example: "Gate is on the left",
  },
];

const book = new ExcelJS.Workbook();
book.creator = PRODUCT_NAME;

const head = (row: ExcelJS.Row) => {
  row.height = 24;
  row.eachCell((cell) => {
    cell.font = { bold: true };
    cell.alignment = { vertical: "middle" };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1EFEA" } };
  });
};

const jobs = book.addWorksheet("Past jobs", { views: [{ state: "frozen", ySplit: 1 }] });
jobs.columns = COLUMNS.map(({ name, width, format }) => ({
  header: name,
  width,
  style: { numFmt: format },
}));
head(jobs.getRow(1));

// Its first column has no word an import knows, so it is never read as jobs.
const help = book.addWorksheet("How to fill it");
help.columns = [
  { header: "Column", width: 18 },
  { header: "Must it be filled?", width: 20 },
  { header: "What goes in it", width: 54 },
  { header: "For example", width: 30 },
];
head(help.getRow(1));
for (const { name, needed, what, example } of COLUMNS) help.addRow([name, needed, what, example]);
help.addRow([]);
help.addRow(["One row is one job. Leave a cell empty when you don't know it: never guess."]);
help.addRow(["Fill in the first sheet, save the file, and drop it on Import past jobs."]);

const file = new URL("../../web/public/servlex-past-jobs.xlsx", import.meta.url);
writeFileSync(file, new Uint8Array(await book.xlsx.writeBuffer()));
console.warn(`Wrote ${file.pathname}`);
