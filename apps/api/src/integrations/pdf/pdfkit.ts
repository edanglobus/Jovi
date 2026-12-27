// pdfkit adapter: one US Letter invoice, layout of design/v4/v0-release/web-invoice.png.
// Text in Inter's letters is laid out by pdfkit, any other by any-script.ts.
import { setImmediate as letOthersRun } from "node:timers/promises";
import PDFDocument from "pdfkit";
import { createAnyScript, isInvisible, type Line } from "./any-script";
import { createFonts, type Fonts } from "./fonts";
import { drawable } from "./picture";
import { type BuiltPdf, PDF_MAX_BYTES, type PdfDocument, PdfTooBig, type PdfWriter } from "./port";

const MARGIN = 54;
const WIDTH = 612 - 2 * MARGIN;
const BOTTOM = 792 - MARGIN;
const RIGHT = MARGIN + WIDTH;
/** The logo's box above the business name, and the space under it. */
const LOGO = { width: 160, height: 48, gap: 10 };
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

function openPdf({ inter }: Fonts, options: PDFKit.PDFDocumentOptions): Pdf {
  // A first font of our own: with none given pdfkit loads Helvetica from a file we don't ship.
  const font = inter.regular.source as unknown as string;
  return new PDFDocument({ size: "LETTER", margin: MARGIN, font, ...options });
}

/** They turn numbers and "$" around, so a price could read as another one. No name needs them. */
const DIRECTION_OVERRIDES = /[\u202d\u202e]/g;

/** The document with "?" for each character the fonts lack, and how many there were. */
function printable(document: PdfDocument, fonts: Fonts) {
  let missing = 0;
  const clean = (text: string) =>
    [
      ...text
        .replace(DIRECTION_OVERRIDES, "")
        .normalize("NFC")
        .replace(/\r\n?/g, "\n")
        .replace(/\t/g, " "),
    ]
      .map((letter) => {
        if (letter === "\n" || isInvisible(letter) || fonts.faceOf(letter, false)) return letter;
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

/** pdfkit's own reader, missing in its types; `image` takes what it answers. */
const openPicture = (pdf: Pdf, bytes: Uint8Array) =>
  (
    pdf as unknown as {
      openImage(bytes: Uint8Array): { width: number; height: number; orientation?: number };
    }
  ).openImage(bytes);

/** Draws top to bottom and keeps its own `y`, so columns can sit side by side. */
function createPage(pdf: Pdf, fonts: Fonts) {
  let y = MARGIN;
  const set = ({ size = 10, bold = false, color = INK }: TextStyle) =>
    pdf.font(fonts.inter[bold ? "bold" : "regular"].source, size).fillColor(color);

  const anyScript = createAnyScript(pdf, fonts);
  const isPlain = (text: string) =>
    [...text].every((letter) => letter === "\n" || fonts.isInter(letter));
  // A row asks for its height and is then drawn: the same lines both times.
  const kept = new Map<string, Line[]>();
  const keyOf = (text: string, { size = 10, bold = false, width = WIDTH }: TextStyle) =>
    JSON.stringify([text, size, bold, width]);
  const linesOf = (text: string, style: TextStyle) => {
    const { size = 10, bold = false, width = WIDTH } = style;
    const key = keyOf(text, style);
    const lines = kept.get(key) ?? [...anyScript.linesOf(text, { size, bold, width })];
    kept.set(key, lines);
    return lines;
  };
  /** Lays out a long text before it is drawn; other requests go between its lines. */
  async function layOut(text: string, style: TextStyle) {
    if (isPlain(text)) return;
    const { size = 10, bold = false, width = WIDTH } = style;
    const lines: Line[] = [];
    for (const line of anyScript.linesOf(text, { size, bold, width })) {
      lines.push(line);
      await letOthersRun();
    }
    kept.set(keyOf(text, style), lines);
  }
  /** Inter's line height and baseline for every script, so rows stay even. */
  function drawAnyScript(text: string, x: number, style: TextStyle, at: number) {
    const { size = 10, color = INK, width = WIDTH, align = "left" } = style;
    const lines = linesOf(text, style);
    const lineHeight = set(style).currentLineHeight(true);
    const ascent = fonts.inter.regular.ascent * size;
    let top = at;
    for (const line of lines) {
      if (top + lineHeight > BOTTOM) {
        pdf.addPage();
        top = MARGIN;
      }
      const left = align === "right" ? x + width - line.width : x;
      anyScript.draw(line, left, top + ascent, size, color);
      top += lineHeight;
    }
    return top;
  }

  const page = {
    layOut,
    get y() {
      return y;
    },
    set y(value: number) {
      y = value;
    },
    height: (text: string, style: TextStyle) =>
      isPlain(text)
        ? set(style).heightOfString(text, { width: style.width ?? WIDTH })
        : linesOf(text, style).length * set(style).currentLineHeight(true),
    /** Draws at x and answers where the text ends; does not move y. */
    text(text: string, x: number, style: TextStyle, at = y) {
      if (!isPlain(text)) return drawAnyScript(text, x, style, at);
      const { width = WIDTH, align = "left" } = style;
      set(style).text(text, x, at, { width, align });
      return pdf.y;
    },
    /** Draws a logo at the left margin, one point per pixel at most, and moves y under it. */
    logo(bytes: Uint8Array) {
      const picture = openPicture(pdf, bytes);
      // A photo on its side: pdfkit turns it when it draws.
      const turned = (picture.orientation ?? 1) > 4;
      const width = turned ? picture.height : picture.width;
      const height = turned ? picture.width : picture.height;
      const scale = Math.min(1, LOGO.width / width, LOGO.height / height);
      const size = { width: width * scale, height: height * scale };
      pdf.image(picture as unknown as Buffer, MARGIN, y, size);
      y += size.height + LOGO.gap;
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

function drawHead(
  page: Page,
  { business, number, date, billTo }: PdfDocument,
  logo: Uint8Array | null,
) {
  const muted = { color: MUTED };
  const left = { width: 330 };
  const right = { width: 150, align: "right" } as const;
  const top = page.y;
  page.y = page.text("INVOICE", RIGHT - right.width, { ...muted, ...right, size: 9 }) + 3;
  page.y = page.text(number, RIGHT - right.width, { ...right, bold: true }) + 3;
  const rightEnd = page.text(date, RIGHT - right.width, { ...muted, ...right });

  page.y = top;
  if (logo) page.logo(logo);
  page.y = page.text(business.name, MARGIN, { ...left, size: 14, bold: true }) + 4;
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

async function drawLines(page: Page, lines: PdfDocument["lines"]) {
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
    // The largest invoice takes a second or more: other requests go between its rows.
    await letOthersRun();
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

async function drawEnd(page: Page, { note, questions }: PdfDocument) {
  for (const part of [note, questions]) {
    if (!part) continue;
    // One line must fit; `text` carries a longer note on to the next page.
    page.y += 24;
    page.fit(14);
    await page.layOut(part, { color: MUTED });
    page.y = page.text(part, MARGIN, { color: MUTED });
  }
}

/** Collects the file; throws once it is over the limit. */
async function bytesOf(pdf: Pdf): Promise<Uint8Array> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of pdf as AsyncIterable<Buffer>) {
    size += chunk.byteLength;
    if (size > PDF_MAX_BYTES) throw new PdfTooBig();
    chunks.push(chunk);
  }
  return new Uint8Array(Buffer.concat(chunks));
}

/** Never the message: it may show the picture's data. pdfkit also throws plain strings. */
const classNameOf = (error: unknown) =>
  error instanceof Error ? error.constructor.name : typeof error;

export function createPdfKitWriter(): PdfWriter {
  // Read and parsed now, so a missing or broken font stops the start, not the first invoice.
  const fonts = createFonts();
  async function build(input: PdfDocument, logo: Uint8Array | null): Promise<BuiltPdf> {
    const { document, missing } = printable(input, fonts);
    const madeAt = new Date(document.madeAt);
    const pdf = openPdf(fonts, {
      info: { Title: `Invoice ${document.number}`, CreationDate: madeAt, ModDate: madeAt },
    });
    const page = createPage(pdf, fonts);
    drawHead(page, document, logo);
    await drawLines(page, document.lines);
    drawSums(page, document);
    await drawEnd(page, document);
    pdf.end();
    return { bytes: await bytesOf(pdf), missing: missing() };
  }
  return {
    async write(document, logo = null) {
      if (!logo) return build(document, null);
      let why: Pick<BuiltPdf, "logoLeftOut" | "logoError"> = { logoLeftOut: "logo_not_drawn" };
      const picture = await drawable(logo);
      if (picture) {
        try {
          return await build(document, picture);
        } catch (error) {
          // Not the logo's fault? Then the build without it throws the same.
          if (error instanceof PdfTooBig) why = { logoLeftOut: "logo_too_big" };
          else why.logoError = classNameOf(error);
        }
      }
      return { ...(await build(document, null)), ...why };
    },
  };
}
