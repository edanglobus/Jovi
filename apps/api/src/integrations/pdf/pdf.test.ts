// The real PDF writer, through the port. Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email
// and agent-os/specs/2026-12-25-1945-invoice-any-script
import { createHash } from "node:crypto";
import { inflateSync } from "node:zlib";
import PDFDocument from "pdfkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPdfWriter, type PdfDocument } from "./index";

/** The font files as the writer sees them: which it read, and which are not there. */
const disk = vi.hoisted(() => ({ read: [] as string[], gone: null as RegExp | null }));

vi.mock("node:fs", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs")>();
  const isGone = (path: unknown) => disk.gone?.test(String(path)) ?? false;
  const orThrow =
    <A extends unknown[], R>(call: (...args: A) => R, seen?: (path: string) => void) =>
    (...args: A) => {
      if (isGone(args[0]))
        throw Object.assign(new Error("ENOENT: no such file"), { code: "ENOENT" });
      seen?.(String(args[0]));
      return call(...args);
    };
  const fs = {
    ...real,
    readFileSync: orThrow(real.readFileSync, (path) => disk.read.push(path)),
    accessSync: orThrow(real.accessSync),
    statSync: orThrow(real.statSync),
    existsSync: (path: string) => !isGone(path) && real.existsSync(path),
  };
  return { ...fs, default: fs };
});

// Reads back what pdfkit writes: inflates the pages and maps the glyphs back by ToUnicode.
type Objects = Map<string, string>;

function objectsOf(bytes: Uint8Array): Objects {
  const found = Buffer.from(bytes)
    .toString("latin1")
    .matchAll(/(\d+) 0 obj\b([\s\S]*?)endobj/g);
  return new Map([...found].map((m) => [m[1] as string, m[2] as string]));
}

function stream(body = "") {
  const found = body.match(/stream\r?\n([\s\S]*?)\r?\nendstream/);
  if (!found) return "";
  const data = Buffer.from(found[1] as string, "latin1");
  return (body.includes("FlateDecode") ? inflateSync(data) : data).toString("latin1");
}

const utf16 = (hex: string) =>
  String.fromCharCode(...(hex.match(/[0-9a-f]{4}/gi) ?? []).map((h) => Number.parseInt(h, 16)));

/** Glyph code to text, from the `bfrange` lines of one ToUnicode map. */
function glyphs(cmap: string) {
  const map = new Map<number, string>();
  const ranges = cmap.matchAll(/<(\w+)>\s*<(\w+)>\s*(\[[^\]]*\]|<[^>]*>)/g);
  for (const [, from = "", to = "", target = ""] of ranges) {
    // The code space line, not a range of letters.
    if (from === "0000" && to === "ffff") continue;
    const list = [...target.matchAll(/<([^>]*)>/g)].map((x) =>
      utf16((x[1] as string).replace(/\s/g, "")),
    );
    const first = Number.parseInt(from, 16);
    for (let code = first; code <= Number.parseInt(to, 16); code++) {
      const value = target.startsWith("[")
        ? list[code - first]
        : String.fromCharCode((list[0] as string).charCodeAt(0) + code - first);
      if (value !== undefined) map.set(code, value);
    }
  }
  return map;
}

interface Font {
  /** "NotoSansHebrew-Bold". */
  name: string;
  letters: Map<number, string>;
  /** By glyph code, in 1/1000 of the size. */
  widths: number[];
}

function fontsOf(objects: Objects) {
  const fonts = new Map<string, Font>();
  const ref = (body: string | undefined, key: string) =>
    objects.get(body?.match(new RegExp(`/${key} \\[?(\\d+) 0 R`))?.[1] ?? "");
  for (const body of objects.values()) {
    for (const [, id = "", object = ""] of body.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const font = objects.get(object);
      const widths = ref(font, "DescendantFonts")?.match(/\/W \[0 \[([^\]]*)\]/)?.[1] ?? "";
      fonts.set(id, {
        name: font?.match(/\/BaseFont \/\w+\+(\S+)/)?.[1] ?? "",
        letters: glyphs(stream(ref(font, "ToUnicode"))),
        widths: widths.split(" ").map(Number),
      });
    }
  }
  return fonts;
}

interface Glyph {
  /** "" for a part of a letter, such as the dot of a beh. */
  text: string;
  code: number;
  font: string;
  size: number;
  /** Drawn with an outline in the color of the letter. */
  outlined: boolean;
  page: number;
  /** Height of the line's baseline from the bottom of the page. */
  y: number;
  /** Left and right side, in points from the left of the page. */
  x: number;
  end: number;
}

/** Every glyph of one page, in the order it is drawn. */
function pageGlyphs(content: string, page: number, fonts: Map<string, Font>): Glyph[] {
  const found: Glyph[] = [];
  let font: Font | undefined;
  let size = 0;
  let mode = 0;
  let pen = 0;
  let y: number | null = null;
  let fill = "";
  let line = "";
  const show = (code: number) => {
    const end = pen + ((font?.widths[code] ?? 0) * size) / 1000;
    const text = font?.letters.get(code) ?? "";
    const outlined = mode === 2 && line === fill;
    const at = { page, y: y ?? 0, x: pen, end };
    found.push({ text, code, font: font?.name ?? "", size, outlined, ...at });
    pen = end;
  };
  const operators: Record<string, (args: string) => void> = {
    BT: () => {
      y = null;
      mode = 0;
    },
    // A mark is moved on its own; its line is where the text began.
    Tm: (args) => {
      const [x = 0, top = 0] = args.split(" ").slice(4).map(Number);
      pen = x;
      y ??= top;
    },
    Tf: (args) => {
      const [id = "", points] = args.slice(1).split(" ");
      font = fonts.get(id);
      size = Number(points);
    },
    Tr: (args) => {
      mode = Number(args);
    },
    scn: (args) => {
      fill = args;
    },
    SCN: (args) => {
      line = args;
    },
    TJ: (args) => {
      for (const [, hex, move] of args.matchAll(/<([0-9a-f]*)>|(-?[\d.]+)/gi)) {
        if (move) pen -= (Number(move) * size) / 1000;
        for (const code of hex?.match(/.{4}/g) ?? []) show(Number.parseInt(code, 16));
      }
    },
  };
  for (const row of content.split("\n")) {
    const [, args = "", name = ""] = row.match(/^(?:(.*) )?(\w+)$/) ?? [];
    operators[name]?.(args);
  }
  return found;
}

function glyphsOf(bytes: Uint8Array): Glyph[] {
  const objects = objectsOf(bytes);
  const fonts = fontsOf(objects);
  const kids = [...objects.values()].find((body) => /\/Type \/Pages\b/.test(body)) ?? "";
  const pages = kids.match(/\/Kids \[([^\]]*)\]/)?.[1]?.matchAll(/(\d+) 0 R/g) ?? [];
  return [...pages].flatMap(([, id = ""], index) => {
    const contents = objects.get(id)?.match(/\/Contents (\d+) 0 R/)?.[1] ?? "";
    return pageGlyphs(stream(objects.get(contents)), index + 1, fonts);
  });
}

/** Marks that steer the layout can be in the file, but nobody sees them. */
const seen = (list: Glyph[]) => list.map(({ text }) => text.replace(/\p{Cf}/gu, "")).join("");
const pdfText = (bytes: Uint8Array) => seen(glyphsOf(bytes));

interface Line {
  page: number;
  y: number;
  x: number;
  end: number;
  glyphs: Glyph[];
  /** Left to right on the paper. */
  text: string;
  /** Right to left on the paper: the reading order of a line that is only Hebrew or Arabic. */
  fromRight: string;
}

/** Sides of the columns. The names at the top start where the Item column does. */
const ITEM = { from: 54, to: 308 };
const QUANTITY = { from: 312, to: 358 };
const LABEL = { from: 262, to: 408 };

/** The lines of one column, top to bottom, with what runs out of it on the right. */
function linesOf(bytes: Uint8Array, column: { from: number; to: number }): Line[] {
  const rows = new Map<string, Glyph[]>();
  for (const glyph of glyphsOf(bytes)) {
    if (glyph.x < column.from - 1 || glyph.x > column.to + 30) continue;
    const key = `${glyph.page} ${glyph.y.toFixed(1)}`;
    rows.set(key, [...(rows.get(key) ?? []), glyph]);
  }
  const lines = [...rows.values()].map((row) => {
    const { page, y } = row[0] as Glyph;
    const x = Math.min(...row.map((glyph) => glyph.x));
    const end = Math.max(...row.map((glyph) => glyph.end));
    const fromRight = seen([...row].reverse()).trim();
    return { page, y, x, end, glyphs: row, text: seen(row).trim(), fromRight };
  });
  return lines.sort((a, b) => a.page - b.page || b.y - a.y);
}

const textsOf = (bytes: Uint8Array, column = ITEM) => linesOf(bytes, column).map((l) => l.text);
const HEBREW = /\p{Script=Hebrew}/u;
const ARABIC = /\p{Script=Arabic}/u;
const HAN = /\p{Script=Han}/u;
const linesIn = (script: RegExp, bytes: Uint8Array, column = ITEM) =>
  linesOf(bytes, column).filter(({ text }) => script.test(text));

/** Letters cut into words of 5 with a space between, `length` signs in all. */
const wordsOf = (letters: string, length: number, start = 0) =>
  Array.from({ length }, (_, n) =>
    n % 6 === 5 ? " " : letters[(start + n + Math.floor(n / 6)) % letters.length],
  ).join("");
const ALEF_TO_TAV = "אבגדהוזחטיכלמנסעפצקרשת";
/** No two of these share a base glyph, so each can be read back. */
const ARABIC_LETTERS = "محدرسعوهطص";
const item = (text: string, quantity = "1") => ({ text, quantity, unit: "$1.00", total: "$1.00" });

/** Where a line wraps is layout, so text is compared without spaces. */
const flat = (text: string) => text.replace(/\s/g, "");
const pageCount = (bytes: Uint8Array) =>
  Buffer.from(bytes)
    .toString("latin1")
    .match(/\/Type \/Page\b/g)?.length ?? 0;

const document = (parts: Partial<PdfDocument> = {}): PdfDocument => ({
  business: {
    name: "Lone Star Locks",
    address: ["100 Congress Ave, Suite 5", "Austin, TX 78701"],
    phone: "+15125550100",
  },
  number: "No. 1042",
  date: "Dec 22, 2026",
  billTo: ["Carla Customer", "1 Main St, Austin"],
  lines: [{ text: "Rekey cylinder", quantity: "2", unit: "$45.00", total: "$90.00" }],
  sums: [
    { label: "Subtotal", value: "$90.00" },
    { label: "Total due", value: "$90.00" },
  ],
  note: "Thank you",
  status: "Due on receipt",
  questions: "Questions? Call +15125550100",
  madeAt: "2026-12-22T15:00:00.000Z",
  ...parts,
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  disk.gone = null;
});

describe("PDF writer", () => {
  it("Given one invoice document, when the real writer builds it twice at different times, then the bytes are the same", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const writer = createPdfWriter();
    vi.setSystemTime(new Date("2026-12-22T16:00:00Z"));
    const first = await writer.write(document());
    vi.setSystemTime(new Date("2027-03-01T09:30:00Z"));

    const second = await writer.write(document());

    expect(Buffer.from(second.bytes).equals(Buffer.from(first.bytes))).toBe(true);
    expect(Buffer.from(first.bytes).subarray(0, 5).toString()).toBe("%PDF-");
  });

  it("Given names in Spanish, Polish, Vietnamese, Greek and Russian, when the PDF is built, then nothing is missing and the text can be read back from it", async () => {
    const names = [
      "Peña Núñez Cerrajería",
      "Łukasz Żółć",
      "Nguyễn Thị Hằng",
      "Γιώργος Παπαδόπουλος",
      "Щербаков Юрий",
    ];

    const built = await createPdfWriter().write(document({ billTo: names }));

    expect(built.missing).toBe(0);
    for (const part of [...names, "No. 1042", "Rekey cylinder", "$90.00", "Due on receipt"]) {
      expect(flat(pdfText(built.bytes))).toContain(flat(part));
    }
  });

  it("Given 50 lines of 200 letters and a note of 1000, when the PDF is built, then it has more than one page, every line and the total are in it, and it is under 1 MB", async () => {
    const marks = Array.from({ length: 50 }, (_, n) => `Row${String(n + 1).padStart(2, "0")}`);
    const lines = marks.map((mark) => ({
      text: `${mark} ${"abcdefghi ".repeat(20)}`.slice(0, 200),
      quantity: "999",
      unit: "$100,000.00",
      total: "$99,900,000.00",
    }));

    const built = await createPdfWriter().write(
      document({
        lines,
        sums: [{ label: "Total due", value: "$98,765.43" }],
        note: "n".repeat(1000),
      }),
    );

    expect(pageCount(built.bytes)).toBeGreaterThan(1);
    const text = flat(pdfText(built.bytes));
    for (const part of [...marks, "$98,765.43"]) expect(text).toContain(part);
    expect(built.bytes.byteLength).toBeLessThan(1024 * 1024);
  });

  it("Given a document that gives a file over 1 MB, when it is built, then the writer throws with the reason `pdf_too_big`; at 1 MB exactly it does not", async () => {
    // Laying out a real 1 MB invoice takes minutes in CI, so the real file gets filler bytes in
    // front, in the stream the writer counts. The writer is the app's own, with its own limit.
    const limit = 1024 * 1024;
    const writer = createPdfWriter();
    const own = (await writer.write(document())).bytes.byteLength;
    const end = PDFDocument.prototype.end;
    const writeWithSize = (size: number) => {
      vi.spyOn(PDFDocument.prototype, "end").mockImplementationOnce(function (
        this: InstanceType<typeof PDFDocument>,
      ) {
        // Two parts at different times, each under the limit: the writer has to add them up.
        const half = Math.floor((size - own) / 2);
        this.push(Buffer.alloc(half));
        setImmediate(() => {
          this.push(Buffer.alloc(size - own - half));
          end.call(this);
        });
      });
      return writer.write(document());
    };

    expect((await writeWithSize(limit)).bytes.byteLength).toBe(limit);
    await expect(writeWithSize(limit + 1)).rejects.toMatchObject({
      name: "PdfTooBig",
      reason: "pdf_too_big",
      message: `the PDF is over ${limit} bytes`,
    });
  });
});

describe("PDF writer: letters of any main script", () => {
  it('Given names in Hebrew, Arabic, Chinese (simplified and traditional), Japanese and Korean, when the PDF is built, then nothing is missing, no "?" is printed and each letter can be read back', async () => {
    const fromLeft = ["王小明", "陈大文", "陳大文", "田中 さくら", "タナカ", "김민준"];
    const fromRight = ["דני כהן", "محمد"];

    const built = await createPdfWriter().write(
      document({ billTo: [...fromLeft, ...fromRight], questions: null }),
    );

    expect(built.missing).toBe(0);
    expect(pdfText(built.bytes)).not.toContain("?");
    const lines = linesOf(built.bytes, ITEM);
    for (const name of fromLeft) expect(lines.map((line) => line.text)).toContain(name);
    for (const name of fromRight) expect(lines.map((line) => line.fromRight)).toContain(name);
  });

  it("Given such a name as the business name (bold), then nothing is missing, and Chinese, Japanese and Korean letters are drawn with an outline; in normal text they are not", async () => {
    const writer = createPdfWriter();
    const build = async (name: string) => {
      const business = { name, address: [name], phone: null };
      const built = await writer.write(document({ business }));
      const [bold, normal] = linesOf(built.bytes, ITEM);
      const kind = (line?: Line) => ({
        fonts: [...new Set(line?.glyphs.map(({ font }) => font))],
        outlined: [...new Set(line?.glyphs.map(({ outlined }) => outlined))],
      });
      return { missing: built.missing, bold: kind(bold), normal: kind(normal) };
    };

    const outlined = await Promise.all(["王小明", "さくら", "김민준"].map(build));
    const ownBold = await Promise.all(["דני", "محمد"].map(build));

    for (const { missing, bold, normal } of outlined) {
      expect(missing).toBe(0);
      expect(bold.outlined).toEqual([true]);
      expect(normal.outlined).toEqual([false]);
    }
    for (const { missing, bold, normal } of ownBold) {
      expect(missing).toBe(0);
      expect(bold).toEqual({ fonts: [expect.stringMatching(/^Noto.*Bold/)], outlined: [false] });
      expect(normal).toEqual({
        fonts: [expect.stringMatching(/^Noto.*Regular/)],
        outlined: [false],
      });
    }
  });

  it('Given an emoji, a Thai and a Hindi letter beside Hebrew, then each of the three is "?", `missing` is 3 and the Hebrew is printed', async () => {
    const built = await createPdfWriter().write(document({ billTo: ["שלום 🔑 ก अ"] }));

    expect(built.missing).toBe(3);
    expect(textsOf(built.bytes)).toContain("? ? ? םולש");
  });

  it('Given invisible direction marks and joiners in a text, then they are not counted as missing and print no "?"', async () => {
    const codes = [
      ...[0x200c, 0x200d, 0x200e, 0x200f, 0x202a, 0x202b, 0x202c, 0x202d, 0x202e],
      ...[0x2066, 0x2067, 0x2068, 0x2069],
      // Zero width space, word joiner, byte order mark, and the two kinds of variation selector.
      ...[0x200b, 0x2060, 0xfeff, 0xfe0f, 0xe0100],
    ];
    const marks = codes.map((code) => String.fromCodePoint(code));

    const built = await createPdfWriter().write(
      document({
        billTo: [...marks.map((mark) => `Ben Cohen${mark}`), ...marks.map((mark) => `דני${mark}`)],
        questions: null,
      }),
    );

    expect(built.missing).toBe(0);
    expect(pdfText(built.bytes)).not.toContain("?");
    // Glyph 0 is the empty box a font draws for a letter it lacks.
    expect(glyphsOf(built.bytes).filter(({ code }) => code === 0)).toEqual([]);
    const texts = textsOf(built.bytes);
    expect(texts.filter((text) => text === "Ben Cohen")).toHaveLength(marks.length);
    expect(texts.filter((text) => text === "ינד")).toHaveLength(marks.length);
  });

  it("Given only letters Inter has, when the PDF is built, then only Inter fonts are in the file and its unpacked streams are the same as before this change", async () => {
    // Made with the writer of B410. Packed bytes can differ by Node version, unpacked ones not.
    const before = "84481ea5dcc37e64df68866287ecf3c249470b3fb6b290c46b166db5ee96fc39";

    const built = await createPdfWriter().write(
      document({
        business: { name: "Peña & Łukasz Locks", address: ["Щербаков 5"], phone: null },
        billTo: ["Nguyễn Thị Hằng", "Γιώργος (Unit 3)"],
        lines: Array.from({ length: 16 }, (_, n) => item(`Rekey ${n} ${"cylinder ".repeat(9)}`)),
        note: `Thank you\n\n${"See you soon, office AV To. ".repeat(40)}`,
      }),
    );

    const objects = objectsOf(built.bytes);
    const names = [...fontsOf(objects).values()].map(({ name }) => name);
    expect(new Set(names)).toEqual(new Set(["Inter-Regular", "Inter-Bold"]));
    const hash = createHash("sha256");
    for (const body of objects.values()) hash.update(stream(body), "latin1");
    expect(hash.digest("hex")).toBe(before);
  });
});

describe("PDF writer: right to left", () => {
  const read = async (text: string) => {
    const built = await createPdfWriter().write(document({ billTo: ["Bill", text] }));
    return linesOf(built.bytes, ITEM);
  };
  const readTexts = async (text: string) => (await read(text)).map((line) => line.text);

  it('Given "דני כהן", then it reads "ןהכ ינד"', async () => {
    const texts = await readTexts("דני כהן");

    expect(texts).toContain("ןהכ ינד");
  });

  it('Given "דני Plumbing 24/7", then it reads "Plumbing 24/7 ינד"', async () => {
    const texts = await readTexts("דני Plumbing 24/7");

    expect(texts).toContain("Plumbing 24/7 ינד");
  });

  it('Given "Ben (בן) Cohen", then it reads "Ben (ןב) Cohen"', async () => {
    const texts = await readTexts("Ben (בן) Cohen");

    expect(texts).toContain("Ben (ןב) Cohen");
  });

  it('Given "דירה 12 (קומה 3)", then the numbers keep their digit order and the brackets open and close around "קומה 3"', async () => {
    const texts = await readTexts("דירה 12 (קומה 3)");

    expect(texts).toContain("(3 המוק) 12 הריד");
  });

  it('Given "محمد ١٢" and "محمد ۱۲۳", then the numbers read "١٢" and "۱۲۳", not turned around', async () => {
    const arabic = await readTexts("محمد ١٢");
    const persian = await readTexts("محمد ۱۲۳");

    expect(arabic).toContain("١٢ دمحم");
    expect(persian).toContain("۱۲۳ دمحم");
  });

  it('Given "ببب", then its three letters are three different joined forms', async () => {
    const lines = await read("ببب");

    const forms = lines.flatMap((line) => line.glyphs).filter(({ text }) => text === "ب");
    expect(forms).toHaveLength(3);
    expect(new Set(forms.map(({ code }) => code)).size).toBe(3);
  });

  it.each([
    ["Fee \u202e00.05$", "Fee 00.05$"],
    ["Fee \u202d00.05$\u202c", "Fee 00.05$"],
    ["דני \u202e00.05", "00.05 ינד"],
  ])(
    "Given a direction override (U+202D or U+202E) in a text, then it is left out and turns no number around (%j)",
    async (text, seen) => {
      const built = await createPdfWriter().write(document({ note: text, questions: null }));

      expect(built.missing).toBe(0);
      expect(textsOf(built.bytes).at(-1)).toBe(seen);
    },
  );

  it("Given a zero width non-joiner or space between two Arabic letters, then they do not join", async () => {
    const joined = await read("بب");
    const split = await Promise.all(["ب\u200cب", "ب\u200bب"].map(read));

    const formsOf = (lines: Line[]) =>
      lines
        .flatMap((line) => line.glyphs)
        .filter(({ text }) => text === "ب")
        .map(({ code }) => code);
    expect(new Set(formsOf(joined)).size).toBe(2);
    for (const lines of split) {
      expect(formsOf(lines)).toHaveLength(2);
      expect(new Set(formsOf(lines)).size).toBe(1);
    }
  });

  it("Given a mark the font of its letter lacks, then it is drawn from its own font, not as an empty box", async () => {
    const lines = await read("a\u05b8 ש\u064e");

    const glyphs = lines.flatMap((line) => line.glyphs);
    expect(glyphs.filter(({ code }) => code === 0)).toEqual([]);
    expect(glyphs.map(({ text }) => text)).toEqual(expect.arrayContaining(["\u05b8", "\u064e"]));
  });

  it("Given Hebrew with vowel points, then every point is printed and stays with its letter", async () => {
    const name = "דָּנִי כֹּהֵן";

    const lines = await read(name);

    const line = lines.find(({ text }) => HEBREW.test(text));
    // Reading order puts each point right after its letter; two on one letter may be swapped.
    expect(line?.fromRight.normalize("NFC")).toBe(name.normalize("NFC"));
    let letter: Glyph | undefined;
    for (const glyph of [...(line?.glyphs ?? [])].reverse()) {
      if (!/\p{M}/u.test(glyph.text)) letter = glyph;
      else {
        expect(glyph.x).toBeGreaterThan((letter?.x ?? Number.NaN) - 1);
        expect(glyph.x).toBeLessThan((letter?.end ?? Number.NaN) + 1);
      }
    }
  });

  it("Given a note with a Hebrew line and an English line, then each line has its own direction", async () => {
    const built = await createPdfWriter().write(
      document({ note: "דני Plumbing 24/7\nBen (בן) Cohen", questions: null }),
    );

    expect(textsOf(built.bytes).slice(-2)).toEqual(["Plumbing 24/7 ינד", "Ben (ןב) Cohen"]);
  });
});

describe("PDF writer: lines and cells in any script", () => {
  const expectInside = (lines: Line[], column: { from: number; to: number }) => {
    for (const { x, end } of lines) {
      expect(x).toBeGreaterThan(column.from - 0.1);
      expect(end).toBeLessThan(column.to + 0.1);
    }
  };

  it("Given a 200 letter Hebrew item, when it wraps, then its first words are on its first line and no line is wider than the Item column", async () => {
    const text = wordsOf(ALEF_TO_TAV, 200);

    const built = await createPdfWriter().write(document({ lines: [item(text)] }));

    const lines = linesIn(HEBREW, built.bytes, ITEM);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines[0]?.fromRight.startsWith(text.slice(0, 11))).toBe(true);
    expect(lines.map((line) => line.fromRight).join(" ")).toBe(text.trim());
    expectInside(lines, ITEM);
  });

  it('Given a 200 letter Chinese item with no spaces, then it wraps inside the column, no line starts with "。" or "，", and the next row starts under its last line', async () => {
    // 25 letters of 10 points fit in the column, so a plain cut puts each of these two first.
    const letters = Array.from({ length: 200 }, (_, n) => String.fromCodePoint(0x4e00 + n));
    letters[25] = "，";
    letters[49] = "。";
    const text = letters.join("");

    const built = await createPdfWriter().write(
      document({ lines: [item(text), item("Next row")] }),
    );

    expect(built.missing).toBe(0);
    const all = linesOf(built.bytes, ITEM);
    const lines = all.filter((line) => HAN.test(line.text));
    expect(lines.map((line) => line.text).join("")).toBe(text);
    expect(lines.length).toBeGreaterThan(7);
    expect(lines.filter((line) => /^[。，]/.test(line.text))).toEqual([]);
    expectInside(lines, ITEM);
    const next = all.find((line) => line.text === "Next row");
    // A row has 20 points of air and a line is 12 high.
    expect((lines.at(-1)?.y ?? 0) - (next?.y ?? 0)).toBeGreaterThan(30);
  });

  it("Given one Hebrew or Arabic word wider than the column, then it is cut inside the column and no letter is lost", async () => {
    const hebrew = "שָלוֹם".repeat(20);
    const arabic = "محمد".repeat(25);

    const built = await createPdfWriter().write(document({ lines: [item(hebrew), item(arabic)] }));

    for (const [script, word] of [
      [HEBREW, hebrew],
      [ARABIC, arabic],
    ] as const) {
      const lines = linesIn(script, built.bytes, ITEM);
      expect(lines.length).toBeGreaterThan(1);
      expect(lines.map((line) => line.fromRight).join("")).toBe(word);
      // A point never goes to the next line without its letter.
      expect(lines.filter((line) => /^\p{M}/u.test(line.fromRight))).toEqual([]);
      expectInside(lines, ITEM);
    }
  });

  it("Given a Hebrew label in the sums, then it ends at the same right edge as the English ones", async () => {
    const built = await createPdfWriter().write(
      document({
        sums: [
          { label: "Subtotal", value: "$90.00" },
          { label: "מס מכירה", value: "$5.00" },
          { label: "Total due", value: "$95.00" },
        ],
      }),
    );

    const lines = linesOf(built.bytes, LABEL);
    const endOf = (text: string) => lines.find((line) => line.text === text)?.end;
    expect(endOf("Subtotal")).toBeCloseTo(LABEL.to, 0);
    expect(endOf("הריכמ סמ")).toBeCloseTo(LABEL.to, 0);
    expect(endOf("Total due")).toBeCloseTo(LABEL.to, 0);
  });

  it("Given Hebrew in the address or an item, then the text starts at the column's left edge", async () => {
    const built = await createPdfWriter().write(
      document({
        business: { name: "Lone Star Locks", address: ["רחוב הרצל"], phone: null },
        lines: [item("החלפת מנעול")],
      }),
    );

    const [address, row] = linesIn(HEBREW, built.bytes, ITEM);
    expect(address?.fromRight).toBe("רחוב הרצל");
    expect(address?.x).toBeCloseTo(ITEM.from, 1);
    expect(row?.fromRight).toBe("החלפת מנעול");
    expect(row?.x).toBeCloseTo(ITEM.from, 1);
  });

  it("Given a 1,000 letter Hebrew note that starts near the page's end, then it goes on to the next page and no letter is lost", async () => {
    const note = wordsOf(ALEF_TO_TAV, 1000);
    const lines = Array.from({ length: 12 }, () => item("Rekey"));

    const built = await createPdfWriter().write(document({ lines, note }));

    // The note is as wide as the page, so its lines are read over all columns.
    const all = linesOf(built.bytes, { from: 54, to: 558 });
    const drawn = all.filter((line) => HEBREW.test(line.text));
    expect(new Set(drawn.map((line) => line.page))).toEqual(new Set([1, 2]));
    expect(drawn.map((line) => line.fromRight).join(" ")).toBe(note.trim());
    for (const { y } of drawn) expect(y).toBeGreaterThan(54);
    // What comes after the note is under it, on the same page.
    expect(all.at(-1)).toMatchObject({ page: 2, text: "Questions? Call +15125550100" });
  });
});

describe("PDF writer: loading and limits of the fonts", () => {
  /** A process that has just started: nothing read, nothing kept. */
  const freshStart = async () => {
    vi.resetModules();
    disk.read = [];
    return (await import("./index")).createPdfWriter;
  };
  const notoRead = () =>
    disk.read.flatMap((path) => path.match(/NotoSans\w+\.ttf/)?.[0] ?? []).sort();

  it("Given a new writer, when only Latin invoices are built, then no Noto file is read; when a Hebrew one is built twice, then only the Hebrew files are read, each once", async () => {
    const writer = (await freshStart())();

    await writer.write(document());
    await writer.write(document());
    const afterLatin = notoRead();
    await writer.write(document({ billTo: ["דני כהן", "רחוב הרצל"] }));
    await writer.write(document({ billTo: ["דני כהן", "רחוב הרצל"] }));

    expect(afterLatin).toEqual([]);
    expect(notoRead()).toEqual(["NotoSansHebrew_400Regular.ttf", "NotoSansHebrew_700Bold.ttf"]);
  });

  it.each([
    "Inter_400Regular",
    "Inter_700Bold",
    "NotoSansHebrew_400Regular",
    "NotoSansHebrew_700Bold",
    "NotoSansArabic_400Regular",
    "NotoSansArabic_700Bold",
    "NotoSansSC_400Regular",
    "NotoSansKR_400Regular",
  ])(
    "Given a font file is not there, when the writer is made, then it throws (%s)",
    async (name) => {
      const createWriter = await freshStart();
      disk.gone = new RegExp(name);

      expect(() => createWriter()).toThrow();
    },
  );

  it.each([
    ["Hebrew", HEBREW, (row: number) => wordsOf(ALEF_TO_TAV, 200, row)],
    ["Arabic", ARABIC, (row: number) => wordsOf(ARABIC_LETTERS, 200, row)],
    [
      "Chinese",
      HAN,
      (row: number) =>
        String.fromCodePoint(
          ...Array.from({ length: 200 }, (_, n) => 0x4e00 + ((row * 200 + n) % 2800)),
        ),
    ],
  ] as const)(
    "Given 50 items of 200 Hebrew, Arabic or Chinese letters, then every row is in the PDF and it is under 1 MB (%s)",
    async (_, script, textOf) => {
      const rows = Array.from({ length: 50 }, (_, n) => item(textOf(n), String(n + 1)));

      const built = await createPdfWriter().write(document({ lines: rows }));

      expect(built.missing).toBe(0);
      const drawn = linesIn(script, built.bytes, ITEM);
      const text = drawn.map((line) => (script === HAN ? line.text : line.fromRight)).join("");
      // Compared as a yes or no: a diff of 10,000 letters helps nobody.
      expect(flat(text) === flat(rows.map((row) => row.text).join(""))).toBe(true);
      const quantities = textsOf(built.bytes, QUANTITY).filter((part) => /^\d+$/.test(part));
      expect(quantities).toEqual(rows.map((row) => row.quantity));
      expect(built.bytes.byteLength).toBeLessThan(1024 * 1024);
    },
    30_000,
  );

  it("Given 50 items of 200 Arabic letters, when the PDF is built, then other work runs between its rows", async () => {
    const lines = Array.from({ length: 50 }, (_, n) => item(wordsOf(ARABIC_LETTERS, 200, n)));
    const writing = createPdfWriter().write(document({ lines }));
    let turns = 0;
    let done = false;
    const others = () => {
      turns += 1;
      if (!done) setImmediate(others);
    };
    setImmediate(others);

    await writing;
    done = true;

    // The first row is drawn before anything else gets a turn.
    expect(turns).toBeGreaterThanOrEqual(lines.length - 1);
  }, 30_000);

  it("Given a note that is one word of 1,000 Arabic letters, when the PDF is built, then other work runs between its lines", async () => {
    let turns = 0;
    let turnsAtEnd = -1;
    // Counted until the layout is over: zipping the file gives others a turn anyway.
    const end = PDFDocument.prototype.end;
    vi.spyOn(PDFDocument.prototype, "end").mockImplementationOnce(function (
      this: InstanceType<typeof PDFDocument>,
    ) {
      turnsAtEnd = turns;
      end.call(this);
    });
    const others = () => {
      turns += 1;
      if (turnsAtEnd < 0) setImmediate(others);
    };
    setImmediate(others);

    const built = await createPdfWriter().write(document({ note: "محمد".repeat(250) }));

    const lines = linesOf(built.bytes, { from: 54, to: 558 }).filter((line) =>
      ARABIC.test(line.text),
    );
    expect(lines.length).toBeGreaterThan(5);
    expect(turnsAtEnd).toBeGreaterThanOrEqual(lines.length);
  }, 30_000);

  it("Given one document with all five scripts, when it is built twice, then the bytes are the same", async () => {
    const names = ["דני כהן", "محمد", "王小明", "さくら", "김민준"];
    const writer = (await freshStart())();

    const first = await writer.write(document({ billTo: names }));
    const second = await writer.write(document({ billTo: names }));

    expect(first.missing).toBe(0);
    expect(Buffer.from(second.bytes).equals(Buffer.from(first.bytes))).toBe(true);
  });
});
