// Real files in, rows out. Spec: agent-os/specs/2026-12-27-0930-import-past-jobs
import { deflateRawSync } from "node:zlib";
import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { kindOfFormat } from "./cell-format";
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

/** A zip of these parts, not packed. */
function zipOf(parts: Record<string, string>) {
  const locals: Buffer[] = [];
  const list: Buffer[] = [];
  let at = 0;
  for (const [name, text] of Object.entries(parts)) {
    const data = Buffer.from(text);
    const local = Buffer.alloc(30 + name.length);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    local.write(name, 30);
    const entry = Buffer.alloc(46 + name.length);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(at, 42);
    entry.write(name, 46);
    locals.push(local, data);
    list.push(entry);
    at += local.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(at, 16);
  return Buffer.concat([...locals, ...list, end]);
}
/** An .xlsx by hand: what no program writes, but a person with bad ideas can. */
const byHand = ({
  sheet,
  book = '<sheet name="Jobs" sheetId="1" r:id="r1"/>',
  bookEnd = "",
  shared = "",
  styles = "",
}: Partial<Record<"sheet" | "book" | "bookEnd" | "shared" | "styles", string>>) =>
  zipOf({
    "xl/workbook.xml": `<workbook xmlns:r="r"><sheets>${book}</sheets>${bookEnd}</workbook>`,
    "xl/_rels/workbook.xml.rels":
      '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml": `<worksheet>${sheet}</worksheet>`,
    "xl/sharedStrings.xml": `<sst>${shared}</sst>`,
    "xl/styles.xml": `<styleSheet>${styles}</styleSheet>`,
  });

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

  it("Given merged cells, when they are read, then each cell has the value, the copies marked; a hidden row is read too", async () => {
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
    const answer = await read(bytes);
    expect(answer.ok && answer.sheets[0]?.rows.map((row) => row.cells[0]?.copied)).toEqual([
      undefined,
      true,
      undefined,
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

  it("Given percents, times and days, then each reads as what it is, and a percent is never a number", async () => {
    const bytes = await xlsx((book) => {
      const sheet = book.addWorksheet("Jobs");
      sheet.addRow([0.35, 0.4, 0.75, 45_730, 45_730.5, 45_730]);
      ["0%", '0.0"%"', "h:mm AM/PM", "d-mmm-yy", "yyyy\\-mm\\-dd hh:mm", '[Red]"day" 0'].forEach(
        (format, i) => {
          sheet.getCell(1, i + 1).numFmt = format;
        },
      );
    });
    const answer = await read(bytes);
    expect(answer.ok && answer.sheets[0]?.rows[0]?.cells).toEqual([
      { text: "35%" },
      { text: "0.4", number: 0.4 },
      { text: "6:00 PM" },
      { text: "2025-03-14", day: "2025-03-14" },
      { text: "2025-03-14", day: "2025-03-14" },
      { text: "45730", number: 45_730 },
    ]);
    expect([0, 9, 14, 20, 22, 44, 49].map((id) => kindOfFormat(id, undefined))).toEqual([
      "number",
      "percent",
      "date",
      "time",
      "date",
      "number",
      "number",
    ]);
    expect(kindOfFormat(170, '_-[$$-409]* #,##0.00_ ;_-[$$-409]* "-"??_ ')).toBe("number");
  });

  it("Given a file that counts its days from 1904, then the days are right", async () => {
    const styles = '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/></cellXfs>';
    const sheet = '<sheetData><row><c s="1"><v>44268</v></c></row></sheetData>';
    const answer = await read(byHand({ sheet, styles, bookEnd: '<workbookPr date1904="1"/>' }));
    expect(answer.ok && answer.sheets[0]?.rows[0]?.cells).toEqual([
      { text: "2025-03-14", day: "2025-03-14" },
    ]);
  });

  it("Given a file made to hang or fill the memory, then it ends fast: read without the trick, or refused", async () => {
    const cell = '<c r="A1" t="inlineStr"><is><t>a</t></is></c>';
    const data = `<sheetData><row r="1">${cell}</row></sheetData>`;
    const started = performance.now();
    expect(
      await texts(byHand({ sheet: `<cols><col min="1" max="900000000"/></cols>${data}` })),
    ).toEqual([[[1, "a"]]]);
    const names = `<definedNames><definedName name="x">'__proto__'!$A$1:$XFD$1048576</definedName></definedNames>`;
    expect(await texts(byHand({ sheet: data, bookEnd: names }))).toEqual([[[1, "a"]]]);
    const merged = `${data}<mergeCells><mergeCell ref="A1:XFD1048576"/></mergeCells>`;
    expect((await texts(byHand({ sheet: merged })))[0]?.[0]).toHaveLength(101);
    // One part under a thousand names is read once.
    const book = '<sheet name="Jobs" r:id="r1"/>'.repeat(1_000);
    expect(await texts(byHand({ sheet: data, book }))).toEqual([[[1, "a"]]]);
    expect(Object.keys(Object.prototype)).toEqual([]);

    const long = `<si><t>${"x".repeat(2_000)}</t></si>`;
    const everywhere = '<row><c t="s"><v>0</v></c></row>'.repeat(4_000);
    const answer = await read(
      byHand({ sheet: `<sheetData>${everywhere}</sheetData>`, shared: long }),
    );
    expect(answer).toEqual({ ok: false, problem: "too_big" });
    const wide = '<row><c r="CV1"><v>1</v></c></row>'.repeat(200_000);
    expect(await read(byHand({ sheet: `<sheetData>${wide}</sheetData>` }))).toEqual({
      ok: false,
      problem: "too_many_rows",
    });
    const brackets = `<numFmts><numFmt numFmtId="170" formatCode="${"[".repeat(400_000)}"/></numFmts>`;
    const styles = `${brackets}<cellXfs>${'<xf numFmtId="170"/>'.repeat(300)}</cellXfs>`;
    expect(await texts(byHand({ sheet: data, styles }))).toEqual([[[1, "a"]]]);
    // Merges the wrong way around must not make room for more.
    const full = "<row><c><v>1</v></c></row>".repeat(5_000);
    const merges =
      '<mergeCell ref="CV1:A9999"/>'.repeat(4_000) + '<mergeCell ref="A1:CV9999"/>'.repeat(3_600);
    expect(
      await read(
        byHand({ sheet: `<sheetData>${full}</sheetData><mergeCells>${merges}</mergeCells>` }),
      ),
    ).toEqual({ ok: false, problem: "too_big" });
    expect(performance.now() - started).toBeLessThan(5_000);
  });

  it("Given a formula with no saved result, then it is not an empty cell and no number; one with an empty result is empty", async () => {
    const cells = '<c t="str"><f>A1</f><v></v></c><c><f>1+1</f></c><c><f>1+1</f><v>2</v></c>';
    const answer = await read(byHand({ sheet: `<sheetData><row>${cells}</row></sheetData>` }));
    expect(answer.ok && answer.sheets[0]?.rows[0]?.cells).toEqual([
      { text: "" },
      { text: "a formula" },
      { text: "2", number: 2 },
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
