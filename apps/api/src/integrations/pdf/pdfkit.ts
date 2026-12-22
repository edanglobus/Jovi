// pdfkit adapter: one US Letter invoice, layout of design/v4/v0-release/web-invoice.png.
// Fonts: byte copies of @expo-google-fonts/inter 0.4.3 (OFL, fonts/LICENSE_FONT), as in the phone
// app. tsup copies them and pdfkit's data.trie next to the bundled server.js.
import { readFileSync } from "node:fs";
import PDFDocument from "pdfkit";
import { PDF_MAX_BYTES, type PdfDocument, type PdfWriter } from "./port";

const MARGIN = 54;
const WIDTH = 612 - 2 * MARGIN;
const BOTTOM = 792 - MARGIN;
const RIGHT = MARGIN + WIDTH;
const INK = "#0f172a";
const MUTED = "#64748b";
const RULE = "#e2e8f0";

/** Line table columns, left to right. */
const columns = [
  { key: "text", title: "Item", x: MARGIN, width: 254, align: "left" },
  { key: "quantity", title: "Qty", x: MARGIN + 264, width: 40, align: "right" },
  { key: "unit", title: "Price", x: MARGIN + 314, width: 90, align: "right" },
  { key: "total", title: "Total", x: MARGIN + 414, width: 90, align: "right" },
] as const;

type Pdf = InstanceType<typeof PDFDocument>;
interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: string;
  width?: number;
  align?: "left" | "right";
}
interface Fonts {
  regular: Buffer;
  bold: Buffer;
}
/** The fontkit font inside pdfkit's current font; pdfkit has no public way to ask for a letter. */
type InnerFont = { _font: { font: { hasGlyphForCodePoint(code: number): boolean } } };

const readFont = (name: string) => readFileSync(new URL(`./fonts/${name}`, import.meta.url));

function openPdf(fonts: Fonts, options: PDFKit.PDFDocumentOptions = {}): Pdf {
  // A first font of our own: with none given pdfkit loads Helvetica from a file we don't ship.
  const font = fonts.regular as unknown as string;
  return new PDFDocument({ size: "LETTER", margin: MARGIN, font, ...options });
}

/** Tells whether both fonts have the letter. */
function createLetterCheck(fonts: Fonts) {
  const inner = [fonts.regular, fonts.bold].map(
    (font) =>
      (openPdf(fonts, { autoFirstPage: false }).font(font) as unknown as InnerFont)._font.font,
  );
  return (code: number) => inner.every((font) => font.hasGlyphForCodePoint(code));
}

/** The document with "?" for each character the fonts lack, and how many there were. */
function printable(document: PdfDocument, hasLetter: (code: number) => boolean) {
  let missing = 0;
  const clean = (text: string) =>
    [...text.normalize("NFC").replace(/\r\n?/g, "\n").replace(/\t/g, " ")]
      .map((letter) => {
        if (letter === "\n" || hasLetter(letter.codePointAt(0) as number)) return letter;
        missing += 1;
        return "?";
      })
      .join("");
  const cleanAll = <T>(value: T): T => {
    if (typeof value === "string") return clean(value) as T;
    if (Array.isArray(value)) return value.map(cleanAll) as T;
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, cleanAll(v)])) as T;
  };
  return { document: cleanAll(document), missing: () => missing };
}

/** Draws top to bottom and keeps its own `y`, so columns can sit side by side. */
function createPage(pdf: Pdf, fonts: Fonts) {
  let y = MARGIN;
  const set = ({ size = 10, bold = false, color = INK }: TextStyle) =>
    pdf.font(bold ? fonts.bold : fonts.regular, size).fillColor(color);
  const page = {
    get y() {
      return y;
    },
    set y(value: number) {
      y = value;
    },
    height: (text: string, style: TextStyle) =>
      set(style).heightOfString(text, { width: style.width ?? WIDTH }),
    /** Draws at x and answers where the text ends; does not move y. */
    text(text: string, x: number, style: TextStyle, at = y) {
      const { width = WIDTH, align = "left" } = style;
      set(style).text(text, x, at, { width, align });
      return pdf.y;
    },
    rule() {
      pdf.moveTo(MARGIN, y).lineTo(RIGHT, y).lineWidth(0.5).strokeColor(RULE).stroke();
    },
    /** Starts a new page when `height` more does not fit. */
    fit(height: number) {
      if (y + height <= BOTTOM) return false;
      pdf.addPage();
      y = MARGIN;
      return true;
    },
  };
  return page;
}
type Page = ReturnType<typeof createPage>;

function drawHead(page: Page, { business, number, date, billTo }: PdfDocument) {
  const muted = { color: MUTED };
  const left = { width: 330 };
  const right = { width: 150, align: "right" } as const;
  const top = page.y;
  page.y = page.text("INVOICE", RIGHT - right.width, { ...muted, ...right, size: 9 }) + 3;
  page.y = page.text(number, RIGHT - right.width, { ...right, bold: true }) + 3;
  const rightEnd = page.text(date, RIGHT - right.width, { ...muted, ...right });

  page.y = page.text(business.name, MARGIN, { ...left, size: 14, bold: true }, top) + 4;
  for (const part of [...business.address, ...(business.phone ? [business.phone] : [])]) {
    page.y = page.text(part, MARGIN, { ...left, ...muted }) + 2;
  }
  page.y = Math.max(page.y, rightEnd) + 20;

  page.y = page.text("Bill to", MARGIN, { ...muted, size: 9 }) + 3;
  billTo.forEach((part, index) => {
    page.y = page.text(part, MARGIN, { ...left, bold: index === 0 }) + 2;
  });
  page.y += 22;
}

function drawLines(page: Page, lines: PdfDocument["lines"]) {
  const titles = () => {
    for (const { title, x, width, align } of columns) {
      page.text(title, x, { width, align, size: 9, color: MUTED });
    }
    page.y += 18;
    page.rule();
  };
  titles();
  for (const line of lines) {
    const height =
      Math.max(...columns.map(({ key, width }) => page.height(line[key], { width }))) + 20;
    if (page.fit(height)) titles();
    for (const { key, x, width, align } of columns) {
      page.text(line[key], x, { width, align }, page.y + 10);
    }
    page.y += height;
    page.rule();
  }
}

function drawSums(page: Page, { sums, status }: PdfDocument) {
  // The totals stay together: a page never starts with half of them.
  page.fit(sums.length * 20 + 50);
  page.y += 14;
  sums.forEach(({ label, value }, index) => {
    const last = index === sums.length - 1;
    const style = { width: 140, align: "right", bold: last } as const;
    page.text(label, RIGHT - 290, { ...style, size: last ? 12 : 10, color: last ? INK : MUTED });
    page.y = page.text(
      value,
      RIGHT - 140,
      { ...style, size: last ? 15 : 10 },
      page.y - Number(last) * 2,
    );
    page.y += 7;
  });
  page.y = page.text(status, RIGHT - 290, { width: 290, align: "right", color: MUTED });
}

function drawEnd(page: Page, { note, questions }: PdfDocument) {
  for (const part of [note, questions]) {
    if (!part) continue;
    // One line must fit; pdfkit itself carries a longer note on to the next page.
    page.y += 24;
    page.fit(14);
    page.y = page.text(part, MARGIN, { color: MUTED });
  }
}

/** Collects the file; throws once it is over the limit. */
async function bytesOf(pdf: Pdf): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of pdf as AsyncIterable<Buffer>) {
    size += chunk.byteLength;
    if (size > PDF_MAX_BYTES) throw new Error(`the PDF is over ${PDF_MAX_BYTES} bytes`);
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

export function createPdfKitWriter(): PdfWriter {
  // Read and parsed now, so a missing or broken font stops the start, not the first invoice.
  const fonts = { regular: readFont("Inter_400Regular.ttf"), bold: readFont("Inter_700Bold.ttf") };
  const hasLetter = createLetterCheck(fonts);
  return {
    async write(input) {
      const { document, missing } = printable(input, hasLetter);
      const madeAt = new Date(document.madeAt);
      const pdf = openPdf(fonts, {
        info: { Title: `Invoice ${document.number}`, CreationDate: madeAt, ModDate: madeAt },
      });
      const page = createPage(pdf, fonts);
      drawHead(page, document);
      drawLines(page, document.lines);
      drawSums(page, document);
      drawEnd(page, document);
      pdf.end();
      return { bytes: await bytesOf(pdf), missing: missing() };
    },
  };
}
