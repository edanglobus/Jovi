// The real PDF writer, through the port. Specs: agent-os/specs/2026-12-22-2107-invoice-pdf-email
// and agent-os/specs/2026-12-25-1945-invoice-any-script
import { createHash, randomBytes } from "node:crypto";
import { crc32, deflateSync, inflateSync } from "node:zlib";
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

// B454. Spec: agent-os/specs/2026-12-26-1700-invoice-logo
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function chunk(type: string, data: Buffer) {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

/** The size header of an 8 bit PNG; color type 0 is gray, 2 is RGB. */
function sizeHeader(width: number, height: number, colorType = 0) {
  const data = Buffer.alloc(13);
  data.writeUInt32BE(width, 0);
  data.writeUInt32BE(height, 4);
  data.set([8, colorType, 0, 0, 0], 8);
  return chunk("IHDR", data);
}

/** A real PNG from its parts; the rows are each a filter byte and the pixels. */
const pngOf = (headers: Buffer[], rows: Buffer) =>
  new Uint8Array(
    Buffer.concat([
      PNG_SIGNATURE,
      ...headers,
      chunk("IDAT", deflateSync(rows)),
      chunk("IEND", Buffer.alloc(0)),
    ]),
  );

const png = (width: number, height: number) =>
  pngOf([sizeHeader(width, height)], Buffer.alloc((width + 1) * height));

/** A real gray baseline JPEG: each 8 x 8 block is the two bits "no change" and "end of block". */
function jpg(width: number, height: number) {
  const marker = (code: number, data: number[]) => [
    0xff,
    code,
    (data.length + 2) >> 8,
    (data.length + 2) & 0xff,
    ...data,
  ];
  const oneCode = (kind: number) => [kind, 1, ...Array(15).fill(0), 0];
  const bits = 2 * Math.ceil(width / 8) * Math.ceil(height / 8);
  const scan = Array<number>(Math.ceil(bits / 8)).fill(0);
  if (bits % 8) scan[scan.length - 1] = (1 << (8 - (bits % 8))) - 1;
  return new Uint8Array([
    0xff,
    0xd8,
    ...marker(0xdb, [0, ...Array(64).fill(1)]),
    ...marker(0xc0, [8, height >> 8, height & 0xff, width >> 8, width & 0xff, 1, 1, 0x11, 0]),
    ...marker(0xc4, oneCode(0x00)),
    ...marker(0xc4, oneCode(0x10)),
    ...marker(0xda, [1, 1, 0x00, 0, 63, 0]),
    ...scan,
    0xff,
    0xd9,
  ]);
}

/** Where each picture is drawn on a page, in points from the top left. */
function picturesOf(bytes: Uint8Array) {
  const objects = objectsOf(bytes);
  const draws = /([\d.]+) 0 0 -([\d.]+) ([\d.]+) ([\d.]+) cm\s+\/\w+ Do/g;
  return [...objects.values()]
    .filter((body) => !/\/Subtype \/Image/.test(body) && !/\/Length1\b/.test(body))
    .flatMap((body) => [...stream(body).matchAll(draws)])
    .map((found) => {
      const [width = 0, height = 0, x = 0, bottom = 0] = found.slice(1).map(Number);
      return { x, top: bottom - height, width, height };
    });
}

/** Where the one picture's own right and up side point, and its first corner, from the top left. */
function placedPicture(bytes: Uint8Array) {
  const drawn = [...objectsOf(bytes).values()]
    .filter((body) => !/\/Subtype \/Image/.test(body) && !/\/Length1\b/.test(body))
    .flatMap((body) => [...stream(body).matchAll(/\bq\n((?:[-\d. ]+ cm\n)+)\/\w+ Do/g)]);
  expect(drawn).toHaveLength(1);
  const moves = (drawn[0]?.[1] ?? "").trim().split("\n");
  // Each move works inside the ones before it.
  const [a, b, c, d, e, f] = moves
    .map((move) => move.split(" ").map(Number) as [number, number, number, number, number, number])
    .reduce(([a, b, c, d, e, f], [a2, b2, c2, d2, e2, f2]) => [
      a2 * a + b2 * c,
      a2 * b + b2 * d,
      c2 * a + d2 * c,
      c2 * b + d2 * d,
      e2 * a + f2 * c + e,
      e2 * b + f2 * d + f,
    ]);
  const round = (value: number) => Math.round(value * 10) / 10 + 0;
  return { right: [a, b].map(round), up: [c, d].map(round), corner: [e, f].map(round) };
}

/** The baseline of the line with this text, from the bottom of the page. */
const baselineOf = (bytes: Uint8Array, text: string) =>
  linesOf(bytes, ITEM).find((line) => line.text === text)?.y ?? 0;

const sameBytes = (a: Uint8Array, b: Uint8Array) => Buffer.from(a).equals(Buffer.from(b));
const NAME = "Lone Star Locks";

describe("PDF writer: the business logo", () => {
  it.each([
    ["PNG", png(800, 100), 160, 20],
    ["JPG", jpg(100, 200), 24, 48],
  ])(
    "Given a PNG or a JPG logo, when the PDF is written, then the picture is above the business name inside 160 x 48 points with its shape kept, and the name, address and phone are still there (%s)",
    async (_kind, logo, width, height) => {
      const writer = createPdfWriter();
      const plain = await writer.write(document(), null);

      const built = await writer.write(document(), logo);

      const [picture, ...more] = picturesOf(built.bytes);
      expect(more).toEqual([]);
      expect(picture?.x).toBeCloseTo(ITEM.from, 1);
      expect(picture?.top).toBeCloseTo(54, 1);
      expect(picture?.width).toBeCloseTo(width, 1);
      expect(picture?.height).toBeCloseTo(height, 1);
      // The name moves down by the picture and the 10 points under it.
      const moved = baselineOf(plain.bytes, NAME) - baselineOf(built.bytes, NAME);
      expect(moved).toBeCloseTo(height + 10, 0);
      expect(textsOf(built.bytes)).toEqual(
        expect.arrayContaining([NAME, "100 Congress Ave, Suite 5", "+15125550100"]),
      );
      expect(built).not.toHaveProperty("logoLeftOut", expect.any(String));
    },
  );

  it("Given a logo smaller than the box, when the PDF is written, then it is not made larger", async () => {
    const built = await createPdfWriter().write(document(), png(40, 20));

    const [picture] = picturesOf(built.bytes);

    expect(picture?.width).toBeCloseTo(40, 1);
    expect(picture?.height).toBeCloseTo(20, 1);
  });

  it("Given no logo, when the PDF is written, then its bytes are the same as before this change", async () => {
    const before = "95134c584aeccb14638d5b5254848086d78619e3a1040f4942f0aaa2a2e5d56d";

    const built = await createPdfWriter().write(document(), null);

    const hash = createHash("sha256").update(built.bytes).digest("hex");
    expect(hash).toBe(before);
  });

  it("Given one document and logo, when the PDF is written twice, then the bytes are the same", async () => {
    const writer = createPdfWriter();
    const logo = png(300, 90);

    const first = await writer.write(document(), logo);
    const second = await writer.write(document(), logo);

    expect(picturesOf(first.bytes)).toHaveLength(1);
    expect(sameBytes(first.bytes, second.bytes)).toBe(true);
  });

  it.each([
    ["a WebP", new TextEncoder().encode("RIFF\x1a\0\0\0WEBPVP8L\x0d\0\0\0/\0\0\0\x10\x07")],
    ["a file that is no picture", new TextEncoder().encode("<svg>not a picture</svg>")],
    ["an empty file", new Uint8Array()],
    ["a cut off PNG", png(200, 60).slice(0, 45)],
    ["a cut off JPG", jpg(200, 60).slice(0, 80)],
    ["over 4 million pixels", png(2001, 2000)],
  ])(
    "Given a WebP, a file that is no picture, a cut off one or one over 4 million pixels, when the PDF is written, then it has the business name only and says `logo_not_drawn` (%s)",
    async (_kind, logo) => {
      const writer = createPdfWriter();
      const plain = await writer.write(document(), null);

      const built = await writer.write(document(), logo);

      expect(built).toMatchObject({ logoLeftOut: "logo_not_drawn" });
      expect(sameBytes(built.bytes, plain.bytes)).toBe(true);
    },
  );

  it.each([
    [
      "unpacks to far more than its size says",
      // 10 x 10 gray is 110 bytes; this is 64 MB.
      () => pngOf([sizeHeader(10, 10)], Buffer.alloc(64 * 1024 * 1024)),
    ],
    [
      "has a second size header",
      () => pngOf([sizeHeader(10, 10), sizeHeader(4000, 4000)], Buffer.alloc(110)),
    ],
  ])(
    "Given a small PNG that unpacks to far more than its size says, or with a second size header, when the PDF is written, then it is refused before it is unpacked in full, and the PDF has the business name only (%s)",
    async (_kind, logo) => {
      const writer = createPdfWriter();
      const plain = await writer.write(document(), null);
      // pdfkit unpacks with no limit, so it must never be given this picture.
      const drawn = vi.spyOn(PDFDocument.prototype, "image");

      const built = await writer.write(document(), logo());

      expect(built).toMatchObject({ logoLeftOut: "logo_not_drawn" });
      expect(drawn).not.toHaveBeenCalled();
      expect(sameBytes(built.bytes, plain.bytes)).toBe(true);
    },
  );

  it("Given a JPG photo saved on its side, when the PDF is written, then it is turned and still fits the box", async () => {
    // Exif orientation 6: 100 x 200 is shown as 200 x 100.
    const exif = Buffer.from(
      "457869660000" + "4d4d002a00000008" + "0001" + "0112000300000001" + "00060000",
      "hex",
    );
    const app1 = Buffer.concat([Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif]);
    const picture = Buffer.from(jpg(100, 200));
    const logo = Buffer.concat([picture.subarray(0, 2), app1, picture.subarray(2)]);
    const writer = createPdfWriter();
    const plain = await writer.write(document(), null);

    const built = await writer.write(document(), new Uint8Array(logo));

    expect(built.logoLeftOut).toBeUndefined();
    // 200 x 100 in 160 x 48 is 96 x 48. Its right side points down and its top to the right, so it
    // is turned a quarter to the right; its bottom left corner is at the top left of the box.
    expect(placedPicture(built.bytes)).toEqual({ right: [0, 48], up: [96, 0], corner: [54, 54] });
    const moved = baselineOf(plain.bytes, NAME) - baselineOf(built.bytes, NAME);
    expect(moved).toBeCloseTo(48 + 10, 0);
  });

  it.each([
    ["c8", 0xc8],
    ["cc", 0xcc],
  ])(
    "Given a JPG with a part that pdfkit takes for the size header, when the PDF is written, then it has the business name only and says `logo_not_drawn` (%s)",
    async (_kind, code) => {
      const picture = Buffer.from(jpg(100, 200));
      const part = Buffer.from([0xff, code, 0, 8, 8, 0xff, 0xff, 0xff, 0xff, 1]);
      const logo = Buffer.concat([picture.subarray(0, 2), part, picture.subarray(2)]);

      const built = await createPdfWriter().write(document(), new Uint8Array(logo));

      expect(built).toMatchObject({ logoLeftOut: "logo_not_drawn" });
      expect(picturesOf(built.bytes)).toEqual([]);
    },
  );

  it("Given a PNG that unpacks to over 16 MB, when the PDF is written, then it is refused before it is unpacked; one of 2000 x 2000 with transparency is still drawn", async () => {
    const writer = createPdfWriter();
    const rgba = (width: number, height: number, depth: 8 | 16) => {
      const header = Buffer.alloc(13);
      header.writeUInt32BE(width, 0);
      header.writeUInt32BE(height, 4);
      header.set([depth, 6, 0, 0, 0], 8);
      return pngOf([chunk("IHDR", header)], Buffer.alloc((width * (depth / 2) + 1) * height));
    };
    const largest = rgba(2000, 2000, 8);
    const over = rgba(1500, 1500, 16);

    const drawn = await writer.write(document(), largest);
    const image = vi.spyOn(PDFDocument.prototype, "image");
    const refused = await writer.write(document(), over);

    expect(drawn.logoLeftOut).toBeUndefined();
    expect(picturesOf(drawn.bytes)).toHaveLength(1);
    expect(refused).toMatchObject({ logoLeftOut: "logo_not_drawn" });
    expect(image).not.toHaveBeenCalled();
  }, 30_000);

  it("Given pdfkit fails on a picture that passed the check, when the PDF is written, then the answer has the error's class name with `logo_not_drawn`, never its message", async () => {
    vi.spyOn(PDFDocument.prototype, "image").mockImplementation(() => {
      throw new RangeError("secret bytes of the picture");
    });

    const built = await createPdfWriter().write(document(), png(40, 20));

    expect(built).toMatchObject({ logoLeftOut: "logo_not_drawn", logoError: "RangeError" });
    expect(JSON.stringify({ ...built, bytes: null })).not.toContain("secret");
    expect(picturesOf(built.bytes)).toEqual([]);
  });

  it.each([["interlaced gray", 8, 0, 1]])(
    "Given a PNG with a see-through color that pdfkit draws wrong, when the PDF is written, then it has the business name only and says `logo_not_drawn` (%s)",
    async (_kind, depth, colorType, interlace) => {
      const header = Buffer.from([0, 0, 0, 1, 0, 0, 0, 1, depth, colorType, 0, 0, interlace]);
      const palette = colorType === 3 ? [chunk("PLTE", Buffer.alloc(6))] : [];
      const parts = (clear: Buffer[]) =>
        pngOf([chunk("IHDR", header), ...palette, ...clear], Buffer.alloc(2));
      const writer = createPdfWriter();

      const solid = await writer.write(document(), parts([]));
      const clear = await writer.write(document(), parts([chunk("tRNS", Buffer.alloc(2))]));

      expect(solid.logoLeftOut).toBeUndefined();
      expect(clear.logoLeftOut).toBe("logo_not_drawn");
    },
  );

  it("Given a logo that makes the PDF larger than 1 MB, when the PDF is written, then it is built without the logo and says `logo_too_big`; a document over 1 MB without a logo still throws", async () => {
    const writer = createPdfWriter();
    const plain = await writer.write(document(), null);
    // Noise does not pack, so the picture alone is over 1 MB.
    const rows = randomBytes((700 * 3 + 1) * 600);
    for (let row = 0; row < 600; row++) rows[row * (700 * 3 + 1)] = 0;
    const logo = pngOf([sizeHeader(700, 600, 2)], rows);

    const built = await writer.write(document(), logo);

    expect(built).toMatchObject({ logoLeftOut: "logo_too_big" });
    expect(sameBytes(built.bytes, plain.bytes)).toBe(true);
    const end = PDFDocument.prototype.end;
    vi.spyOn(PDFDocument.prototype, "end").mockImplementation(function (
      this: InstanceType<typeof PDFDocument>,
    ) {
      this.push(Buffer.alloc(1024 * 1024));
      end.call(this);
    });
    await expect(writer.write(document(), png(40, 20))).rejects.toMatchObject({
      reason: "pdf_too_big",
    });
  });
});

// B784. Spec: agent-os/specs/2026-12-26-2241-small-color-logos
type Depth = 1 | 2 | 4;

interface Palette {
  depth: Depth;
  /** One color number per pixel, row by row. */
  pixels: number[][];
  colors: number[][];
  /** See-through values of the first colors. */
  clear: number[];
  interlace?: 0 | 1;
}

/** 16, 4 or 2 colors, each its own, and a pattern that differs from row to row. */
function paletteLogo(depth: Depth, width: number, height: number): Palette {
  const count = 2 ** depth;
  return {
    depth,
    pixels: Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => (x + y * 3 + (x >> 2)) % count),
    ),
    colors: Array.from({ length: count }, (_, n) => [n * 15, 255 - n * 7, (n * 53) % 256]),
    clear: Array.from({ length: count }, (_, n) => (n * 101) % 256),
  };
}

/** The pixels of one row, packed from the high bits of each byte. */
function packedRow(row: number[], depth: Depth) {
  const bytes = Buffer.alloc(Math.ceil((row.length * depth) / 8));
  row.forEach((pixel, x) => {
    const at = Math.floor((x * depth) / 8);
    bytes[at] = (bytes[at] ?? 0) | (pixel << (8 - depth - ((x * depth) % 8)));
  });
  return bytes;
}

/** What a PNG filter takes away from a byte, one byte per step to the left. */
function predicted(filter: number, left: number, up: number, corner: number) {
  if (filter === 1) return left;
  if (filter === 2) return up;
  if (filter === 3) return (left + up) >> 1;
  if (filter !== 4) return 0;
  const guess = left + up - corner;
  const [a, b, c] = [left, up, corner].map((value) => Math.abs(guess - value)) as number[];
  if ((a as number) <= (b as number) && (a as number) <= (c as number)) return left;
  return (b as number) <= (c as number) ? up : corner;
}

/** The unpacked data of a PNG: each row is its filter byte and the filtered bytes. */
function filteredRows({ pixels, depth }: Palette, filterOf: (row: number) => number) {
  const rows = pixels.map((row) => packedRow(row, depth));
  return Buffer.concat(
    rows.map((row, y) => {
      const filter = filterOf(y);
      const out = row.map(
        (byte, x) =>
          (byte -
            predicted(filter, row[x - 1] ?? 0, rows[y - 1]?.[x] ?? 0, rows[y - 1]?.[x - 1] ?? 0)) &
          0xff,
      );
      return Buffer.concat([Buffer.from([filter]), out]);
    }),
  );
}

function palettePng(logo: Palette, rows = filteredRows(logo, () => 0)) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(logo.pixels[0]?.length ?? 0, 0);
  header.writeUInt32BE(logo.pixels.length, 4);
  header.set([logo.depth, 3, 0, 0, logo.interlace ?? 0], 8);
  return pngOf(
    [
      chunk("IHDR", header),
      chunk("PLTE", Buffer.from(logo.colors.flat())),
      chunk("tRNS", Buffer.from(logo.clear)),
    ],
    rows,
  );
}

/** Red, green, blue and see-through value of each pixel a reader of the PNG should see. */
const colorsOf = ({ pixels, colors, clear }: Palette) =>
  pixels.map((row) => row.map((pixel) => [...(colors[pixel] ?? []), clear[pixel] ?? 255]));

/** The same, read back from the one picture in the PDF. */
function drawnColors(bytes: Uint8Array) {
  const objects = objectsOf(bytes);
  const [picture = "", ...more] = [...objects.values()].filter((body) =>
    /\/SMask \d+ 0 R/.test(body),
  );
  expect(more).toEqual([]);
  const numberOf = (key: string) => Number(picture.match(new RegExp(`/${key} (\\d+)`))?.[1]);
  const [width, height, depth] = [
    numberOf("Width"),
    numberOf("Height"),
    numberOf("BitsPerComponent") as Depth | 8,
  ];
  const space = picture.match(/\/ColorSpace \[\/Indexed \/DeviceRGB \d+ (\d+) 0 R/)?.[1] ?? "";
  const palette = Buffer.from(stream(objects.get(space)), "latin1");
  const alpha = Buffer.from(stream(objects.get(String(numberOf("SMask")))), "latin1");
  const data = Buffer.from(stream(picture), "latin1");
  const size = Math.ceil((width * depth) / 8);
  let above = Buffer.alloc(size);
  return Array.from({ length: height }, (_, y) => {
    const at = y * (size + 1);
    const row = Buffer.alloc(size);
    for (let x = 0; x < size; x++) {
      const taken = predicted(data[at] ?? 0, row[x - 1] ?? 0, above[x] ?? 0, above[x - 1] ?? 0);
      row[x] = ((data[at + 1 + x] ?? 0) + taken) & 0xff;
    }
    above = row;
    return Array.from({ length: width }, (_, x) => {
      const byte = row[Math.floor((x * depth) / 8)] ?? 0;
      const pixel = (byte >> (8 - depth - ((x * depth) % 8))) & (2 ** depth - 1);
      return [...palette.subarray(pixel * 3, pixel * 3 + 3), alpha[y * width + x]];
    });
  });
}

describe("PDF writer: logos with few colors", () => {
  const write = (logo: Uint8Array) => createPdfWriter().write(document(), logo);

  it.each([1, 2, 4] as const)(
    "Given a see-through PNG with a palette of 1, 2 or 4 bits, when the PDF is written, then the logo is drawn with each pixel's own color and see-through value, and `logoLeftOut` is not set (%i)",
    async (depth) => {
      const logo = paletteLogo(depth, 16, 6);

      const built = await write(palettePng(logo));

      expect(built.logoLeftOut).toBeUndefined();
      expect(drawnColors(built.bytes)).toEqual(colorsOf(logo));
    },
  );

  it.each([
    [1, 11],
    [2, 7],
    [4, 5],
  ] as const)(
    "Given such a PNG whose width does not fill its last byte, when the PDF is written, then each row still starts at its own first pixel (%i bits, %i wide)",
    async (depth, width) => {
      const logo = paletteLogo(depth, width, 5);

      const built = await write(palettePng(logo));

      expect(built.logoLeftOut).toBeUndefined();
      expect(drawnColors(built.bytes)).toEqual(colorsOf(logo));
    },
  );

  it.each([
    ["none, sub, up, average, Paeth", (row: number) => row % 5],
    ["sub", () => 1],
    ["up", () => 2],
    ["average", () => 3],
    ["Paeth", () => 4],
  ])(
    "Given such a PNG with each of the five row filters, when the PDF is written, then its pixels are the same as with no filter (%s)",
    async (_kind, filterOf) => {
      const logo = paletteLogo(4, 23, 10);
      const filtered = palettePng(logo, filteredRows(logo, filterOf));

      const plain = await write(palettePng(logo));
      const built = await write(filtered);

      expect(built.logoLeftOut).toBeUndefined();
      expect(drawnColors(built.bytes)).toEqual(drawnColors(plain.bytes));
      expect(drawnColors(built.bytes)).toEqual(colorsOf(logo));
    },
  );

  it("Given such a PNG with fewer see-through values than colors, when the PDF is written, then the other colors are solid", async () => {
    const logo = { ...paletteLogo(2, 8, 3), clear: [0, 128] };

    const built = await write(palettePng(logo));

    expect(built.logoLeftOut).toBeUndefined();
    expect(drawnColors(built.bytes)).toEqual(colorsOf(logo));
  });

  it("Given one document and such a logo, when the PDF is written twice, then the bytes are the same", async () => {
    const writer = createPdfWriter();
    const logo = palettePng(paletteLogo(4, 40, 20));

    const first = await writer.write(document(), logo);
    const second = await writer.write(document(), logo);

    expect(picturesOf(first.bytes)).toHaveLength(1);
    expect(sameBytes(first.bytes, second.bytes)).toBe(true);
  });

  it("Given such a PNG of 2000 x 2000, when the PDF is written, then the logo is drawn", async () => {
    const logo = palettePng(paletteLogo(4, 2000, 2000));

    const built = await write(logo);

    expect(built.logoLeftOut).toBeUndefined();
    expect(picturesOf(built.bytes)).toHaveLength(1);
  }, 30_000);
});

describe("PDF writer: a hostile logo with few colors", () => {
  /** 2 colors at 4 bits, so there are color numbers with no color. */
  const sound: Palette = {
    depth: 4,
    pixels: [
      [0, 1, 0, 1],
      [1, 0, 1, 0],
    ],
    colors: [
      [0, 0, 0],
      [255, 255, 255],
    ],
    clear: [0, 255],
  };

  /** The sound twin is drawn, so the faulty one is refused for its own fault. */
  async function refused(faulty: Uint8Array, twin = sound) {
    const writer = createPdfWriter();
    const plain = await writer.write(document(), null);
    const drawn = await writer.write(document(), palettePng(twin));
    expect(drawn.logoLeftOut).toBeUndefined();
    const given = vi.spyOn(
      PDFDocument.prototype as unknown as { openImage(bytes: Uint8Array): unknown },
      "openImage",
    );

    const built = await writer.write(document(), faulty);

    expect(built).toMatchObject({ logoLeftOut: "logo_not_drawn" });
    expect(built.logoError).toBeUndefined();
    expect(sameBytes(built.bytes, plain.bytes)).toBe(true);
    return given;
  }

  it.each([
    [
      "an unknown row filter",
      palettePng(
        sound,
        filteredRows(sound, () => 5),
      ),
    ],
    [
      "a pixel with no color",
      palettePng({
        ...sound,
        pixels: [
          [0, 1, 2, 1],
          [1, 0, 1, 0],
        ],
      }),
    ],
    ["more see-through values than colors", palettePng({ ...sound, clear: [0, 255, 9] })],
  ])(
    "Given such a PNG with an unknown row filter, a pixel with no color in the palette, or more see-through values than colors, when the PDF is written, then it does not throw, has the business name only and says `logo_not_drawn` (%s)",
    async (_kind, logo) => {
      await refused(logo);
    },
  );

  it.each([
    ["cut off", () => palettePng(sound).slice(0, -20)],
    [
      "unpacks to more",
      () => palettePng(sound, Buffer.concat([filteredRows(sound, () => 0), Buffer.alloc(1)])),
    ],
    ["unpacks to less", () => palettePng(sound, filteredRows(sound, () => 0).subarray(0, -1))],
    ["over 4 million pixels", () => palettePng(paletteLogo(4, 2001, 2000))],
  ])(
    "Given such a PNG that is cut off, unpacks to more or less than its size says, or has over 4 million pixels, when the PDF is written, then it does not throw, has the business name only, says `logo_not_drawn`, and pdfkit never gets the picture (%s)",
    async (_kind, logo) => {
      const given = await refused(logo());

      expect(given).not.toHaveBeenCalled();
    },
  );

  it("Given an interlaced see-through PNG with a palette, when the PDF is written, then it has the business name only and says `logo_not_drawn`", async () => {
    // One pixel is in the first pass only, so both kinds have the same data.
    const one: Palette = { ...sound, pixels: [[1]] };

    await refused(palettePng({ ...one, interlace: 1 }), one);
  });
});
