// Real files in, rows out. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import { deflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { createSpreadsheetReader } from "./index";

const LIMITS = { rows: 5_000 };
const read = (bytes: Uint8Array | string, limits = LIMITS) =>
  createSpreadsheetReader().read(typeof bytes === "string" ? Buffer.from(bytes) : bytes, limits);
const texts = async (bytes: Uint8Array | string) => {
  const answer = await read(bytes);
  if (!answer.ok) throw new Error(answer.problem);
  return answer.sheets.map((sheet) =>
    sheet.rows.map((row) => [row.row, ...row.cells.map((c) => c.text)]),
  );
};
async function xlsx(fill: (book: ExcelJS.Workbook) => void) {
  const book = new ExcelJS.Workbook();
  fill(book);
  return new Uint8Array(await book.xlsx.writeBuffer());
}

/** A zip with one deflated file of zeros. */
function bomb(name: string, size: number) {
  const packed = deflateRawSync(Buffer.alloc(size));
  const local = Buffer.alloc(30 + name.length);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(name.length, 26);
  local.write(name, 30);
  const entry = Buffer.alloc(46 + name.length);
  entry.writeUInt32LE(0x02014b50, 0);
  entry.writeUInt16LE(8, 10);
  entry.writeUInt32LE(packed.length, 20);
  entry.writeUInt32LE(10, 24); // Lies about its size.
  entry.writeUInt16LE(name.length, 28);
  entry.write(name, 46);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(local.length + packed.length, 16);
  return Buffer.concat([local, packed, entry, end]);
}

describe("reading a file", () => {
  it("Given an .xlsx file, when it is read, then every sheet comes with its rows, and dates, numbers, formula results and rich text come as values", async () => {
    const bytes = await xlsx((book) => {
      const jobs = book.addWorksheet("March");
      jobs.addRow(["Date", "Name", "Price", "Net"]);
      jobs.addRow([]);
      jobs.addRow([
        new Date(Date.UTC(2025, 2, 14)),
        { richText: [{ text: "Maria " }, { text: "Lopez" }] },
        150.5,
        { formula: "C3-50", result: 100.5 },
      ]);
      jobs.addRow([
        null,
        { text: "J. Chen", hyperlink: "mailto:j@example.com" },
        { formula: "1/0", result: { error: "#DIV/0!" } },
        "ab\nc",
      ]);
      book.addWorksheet("Empty");
      book.addWorksheet("Hidden", { state: "hidden" }).addRow(["secret"]);
    });
    const answer = await read(bytes);
    expect(answer).toEqual({
      ok: true,
      sheets: [
        {
          name: "March",
          hidden: false,
          rows: [
            {
              row: 1,
              cells: [{ text: "Date" }, { text: "Name" }, { text: "Price" }, { text: "Net" }],
            },
            {
              row: 3,
              cells: [
                { text: "2025-03-14", day: "2025-03-14" },
                { text: "Maria Lopez" },
                { text: "150.5", number: 150.5 },
                { text: "100.5", number: 100.5 },
              ],
            },
            {
              row: 4,
              cells: [{ text: "" }, { text: "J. Chen" }, { text: "#DIV/0!" }, { text: "ab c" }],
            },
          ],
        },
        { name: "Hidden", hidden: true, rows: [{ row: 1, cells: [{ text: "secret" }] }] },
      ],
    });
  });

  it("Given merged cells, when they are read, then each cell has the value; a hidden row is read too", async () => {
    const bytes = await xlsx((book) => {
      const sheet = book.addWorksheet("Jobs");
      sheet.addRow(["3/14/2025", "J. Chen"]);
      sheet.addRow([null, "Ana Ruiz"]);
      sheet.addRow(["3/15/2025", "Lee Park"]).hidden = true;
      sheet.mergeCells("A1:A2");
    });
    expect(await texts(bytes)).toEqual([
      [
        [1, "3/14/2025", "J. Chen"],
        [2, "3/14/2025", "Ana Ruiz"],
        [3, "3/15/2025", "Lee Park"],
      ],
    ]);
  });

  it("Given a CSV with commas, semicolons or tabs, quotes, line breaks in quotes and a BOM, then the cells are right", async () => {
    const same = [
      [
        [1, "Date", "Name"],
        [2, "3/14/2025", 'Lopez, "Mia"'],
        [4, "3/15/2025", "J; Chen"],
      ],
    ];
    const lines = (mark: string) =>
      [
        "Date",
        mark,
        "Name\r\n3/14/2025",
        mark,
        '"Lopez, ""Mia"""\r\n\r\n3/15/2025',
        mark,
        '"J; Chen"\r\n',
      ].join("");
    expect(await texts(lines(","))).toEqual(same);
    expect(await texts(`\uFEFF${lines(";")}`)).toEqual(same);
    expect(await texts(lines("\t"))).toEqual(same);
    expect(await texts('a,"x\ny"\nb,c')).toEqual([
      [
        [1, "a", "x y"],
        [2, "b", "c"],
      ],
    ]);
    expect(await texts(new Uint8Array([0x4a, 0x6f, 0x73, 0xe9, 0x2c, 0x31]))).toEqual([
      [[1, "José", "1"]],
    ]);
    expect(await texts(new Uint8Array(Buffer.from("\uFEFFa\tb", "utf16le")))).toEqual([
      [[1, "a", "b"]],
    ]);
  });

  it("Given the mark our own download puts before a cell a sheet could run, when it comes back, then the cell is as it was", async () => {
    expect(await texts("'=1+1,'@home,'+15551110001,'tis,it's")).toEqual([
      [[1, "=1+1", "@home", "+15551110001", "'tis", "it's"]],
    ]);
  });

  it("Given a file with a password, an .xls, a broken file, an empty one, over 5,000 rows, or one that unzips to over 12 MB, then it is refused with that reason", async () => {
    const problem = async (bytes: Uint8Array | string, limits = LIMITS) => {
      const answer = await read(bytes, limits);
      return answer.ok ? "ok" : answer.problem;
    };
    const old = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    const good = await xlsx((book) => {
      const sheet = book.addWorksheet("Jobs");
      for (let i = 0; i < 300; i++) sheet.addRow([i, "a"]);
    });
    expect(await problem(Buffer.concat([old, Buffer.from("EncryptedPackage", "utf16le")]))).toBe(
      "password",
    );
    expect(await problem(old)).toBe("not_supported");
    expect(await problem("<html><table>")).toBe("not_supported");
    expect(await problem("%PDF-1.7")).toBe("not_supported");
    expect(await problem(new Uint8Array([0x89, 0x50, 0, 1]))).toBe("not_supported");
    expect(await problem(bomb("word/document.xml", 10))).toBe("not_supported");
    expect(await problem(good.slice(0, good.length - 200))).toBe("broken");
    expect(await problem(bomb("xl/workbook.xml", 10))).toBe("broken");
    expect(await problem("")).toBe("empty");
    expect(await problem("\n\n,,\n")).toBe("empty");
    expect(await problem(await xlsx((book) => book.addWorksheet("Jobs")))).toBe("empty");
    expect(await problem(good, { rows: 50 })).toBe("too_many_rows");
    expect(await problem("a,b\n".repeat(300), { rows: 50 })).toBe("too_many_rows");
    expect(await problem(bomb("xl/workbook.xml", 21 * 1024 * 1024))).toBe("too_big");
  });
});
