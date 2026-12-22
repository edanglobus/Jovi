// The real PDF writer, through the port. Spec: agent-os/specs/2026-12-22-2107-invoice-pdf-email
import { inflateSync } from "node:zlib";
import PDFDocument from "pdfkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createPdfWriter, type PdfDocument } from "./index";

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

function fontsOf(objects: Objects) {
  const fonts = new Map<string, Map<number, string>>();
  for (const body of objects.values()) {
    for (const [, name, ref] of body.matchAll(/\/(F\d+) (\d+) 0 R/g)) {
      const toUnicode = objects.get(ref as string)?.match(/\/ToUnicode (\d+) 0 R/)?.[1];
      if (toUnicode) fonts.set(name as string, glyphs(stream(objects.get(toUnicode))));
    }
  }
  return fonts;
}

const decode = (run: string, font: Map<number, string> | undefined) =>
  [...run.matchAll(/<([0-9a-f]*)>/gi)]
    .flatMap((hex) => (hex[1] as string).match(/.{4}/g) ?? [])
    .map((code) => font?.get(Number.parseInt(code, 16)) ?? "")
    .join("");

function pdfText(bytes: Uint8Array) {
  const objects = objectsOf(bytes);
  const fonts = fontsOf(objects);
  let text = "";
  for (const body of objects.values()) {
    const content = stream(body);
    if (content.includes("begincmap") || !/ Tf\b/.test(content)) continue;
    let font: Map<number, string> | undefined;
    const shown = content.matchAll(/\/(F\d+) [\d.]+ Tf|(\[[^\]]*\] TJ|<[0-9a-f]*> Tj)/gi);
    for (const [, name, run] of shown) {
      if (name) font = fonts.get(name);
      else text += decode(run as string, font);
    }
  }
  return text;
}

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

  it('Given a name in Hebrew, Arabic or Chinese or an emoji, when the PDF is built, then each such character is "?" and missing counts them', async () => {
    const built = await createPdfWriter().write(
      document({
        billTo: ["Dana שלום"],
        lines: [{ text: "Key مرحبا", quantity: "1", unit: "$1.00", total: "$1.00" }],
        note: "王小明 🔑 end",
      }),
    );

    expect(built.missing).toBe(4 + 5 + 3 + 1);
    const text = flat(pdfText(built.bytes));
    expect(text).toContain("Dana????");
    expect(text).toContain("Key?????");
    expect(text).toContain("????end");
    expect(text).not.toMatch(/[\u0590-\u06ff\u4e00-\u9fff]|🔑/u);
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

  it("Given a document that gives a file over 1 MB, when it is built, then the writer throws; at 1 MB exactly it does not", async () => {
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
    await expect(writeWithSize(limit + 1)).rejects.toThrow(`over ${limit} bytes`);
  });
});
