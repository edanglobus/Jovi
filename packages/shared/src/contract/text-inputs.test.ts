// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552). The texts the routes take in
// beside a job's own (those are in jobs.test.ts, B524): part names, job type names, search, reasons.
// The rest, at the end: agent-os/specs/2026-12-24-0430-clean-text-left (B571).
import { describe, expect, it } from "vitest";
import {
  addJobType,
  businessDetailsSchema,
  cancelJob,
  closeJob,
  closeSchema,
  correctJobAmount,
  createBusiness,
  createEstimate,
  createFixRequest,
  createInvite,
  createInvoice,
  editCustomer,
  editEstimate,
  editInvoice,
  editJobType,
  estimateSchema,
  exportJobs,
  fixRequestSchema,
  handBackJob,
  invoiceSchema,
  pendingInviteSchema,
  previewJobClose,
  queueJobsExport,
  searchCustomers,
  searchJobs,
  searchJobsTable,
  sendFeedback,
  signUp,
  teamMemberSchema,
  updateBusinessDetails,
} from "../index";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const ID = "0193b6a0-7c00-7000-8000-0000000000c1";
const TECH = "0193b6a0-7c00-7000-8000-0000000000a1";

interface Parsed {
  success: boolean;
  data?: unknown;
  error?: { issues: { path: PropertyKey[] }[] };
}
type Parse = (text: string) => Parsed;

const NOT_LINES = ["\u0000", "\u0007", "\u000b", "\u001b", "\u007f", "\u0085", "\u009f"];
const HALVES = ["\ud83d", "\ude00"];
const NOT_IN_TEXT = [...NOT_LINES, ...HALVES];
const ANY = [...NOT_IN_TEXT, "\t", "\n", "\r", "\r\n"];

const part = (name: string) => ({ name, quantity: 1, costCents: 500, paidBy: "tech" });
const money = (name: string) => ({
  businessId: BUSINESS,
  amountCents: 20_000,
  parts: [part(name)],
  paymentMethod: "cash",
});

const partNames: Record<string, Parse> = {
  closeJob: (name) => closeJob.body.safeParse({ ...money(name), result: "done" }),
  previewJobClose: (name) => previewJobClose.body.safeParse(money(name)),
};
const typeNames: Record<string, Parse> = {
  addJobType: (name) =>
    addJobType.body.safeParse({
      businessId: BUSINESS,
      name,
      icon: "key",
      durationMinutes: 30,
      priceMinCents: null,
      priceMaxCents: null,
    }),
  editJobType: (name) => editJobType.body.safeParse({ businessId: BUSINESS, name }),
};
const searches: Record<string, Parse> = {
  searchCustomers: (q) => searchCustomers.body.safeParse({ q }),
  searchJobs: (q) => searchJobs.body.safeParse({ q }),
  searchJobsTable: (q) => searchJobsTable.body.safeParse({ businessId: BUSINESS, q }),
  exportJobs: (q) => exportJobs.body.safeParse({ businessId: BUSINESS, q }),
  queueJobsExport: (q) => queueJobsExport.body.safeParse({ id: ID, businessId: BUSINESS, q }),
};
const customerTexts: Record<string, Parse> = {
  name: (name) => editCustomer.body.safeParse({ businessId: BUSINESS, name }),
  lastAddress: (lastAddress) => editCustomer.body.safeParse({ businessId: BUSINESS, lastAddress }),
};
const reasons: Record<string, Parse> = {
  reason: (reason) => cancelJob.body.safeParse({ businessId: BUSINESS, reason }),
  cancelReason: (cancelReason) =>
    closeJob.body.safeParse({ businessId: BUSINESS, result: "customer_canceled", cancelReason }),
};

const codes = (text: string) =>
  [...text].map((one) => one.charCodeAt(0).toString(16).padStart(4, "0")).join(" ");
/** One line per route and character: "closeJob 0009 -> parts.0.name". */
const answers = (parsers: Record<string, Parse>, characters: string[]) =>
  Object.entries(parsers).flatMap(([name, parse]) =>
    characters.map((character) => {
      const parsed = parse(`Dead${character}bolt`);
      const paths = parsed.error?.issues.map((one) => one.path.join("."));
      return `${name} ${codes(character)} -> ${parsed.success ? "passes" : paths?.join()}`;
    }),
  );
const refusedOn = (
  parsers: Record<string, Parse>,
  characters: string[],
  path: (name: string) => string,
) =>
  Object.keys(parsers).flatMap((name) =>
    characters.map((one) => `${name} ${codes(one)} -> ${path(name)}`),
  );

describe("the other job texts (B552)", () => {
  it("Given a NUL, tab, line break, DEL, C1 character or half a surrogate pair inside a part name, when `closeJob` or `previewJobClose` is parsed, then it fails on `parts.0.name`", () => {
    const said = answers(partNames, ANY);

    expect(said).toEqual(refusedOn(partNames, ANY, () => "parts.0.name"));
  });

  it("Given the same inside a job type name, when `addJobType` or `editJobType` is parsed, then it fails on `name`", () => {
    const said = answers(typeNames, ANY);

    expect(said).toEqual(refusedOn(typeNames, ANY, () => "name"));
  });

  it("Given the same inside `q`, when `searchCustomers`, `searchJobs`, `searchJobsTable`, `exportJobs` or `queueJobsExport` is parsed, then it fails on `q`", () => {
    const said = answers(searches, ANY);

    expect(said).toEqual(refusedOn(searches, ANY, () => "q"));
  });

  it("Given half a surrogate pair in `name` or `lastAddress`, when `editCustomer` is parsed, then it fails on that field", () => {
    const said = answers(customerTexts, HALVES);

    expect(said).toEqual(refusedOn(customerTexts, HALVES, (field) => field));
  });

  it("Given a control character other than a tab or line break, or half a surrogate pair, in the reason, when `cancelJob` or a customer canceled `closeJob` is parsed, then it fails on `reason` or `cancelReason`", () => {
    const characters = [...NOT_LINES, ...HALVES];

    const said = answers(reasons, characters);

    expect(said).toEqual(refusedOn(reasons, characters, (field) => field));
  });

  it("Given a reason with tabs, `\\n`, `\\r\\n` and `\\r`, when either is parsed, then it passes and every line break is `\\n`", () => {
    const typed = "Gate\t42\nDog\r\nCall first\rRing twice\r\n\r\nBye";

    const saved = Object.entries(reasons).map(([field, parse]) => [field, parse(typed).data]);

    const clean = "Gate\t42\nDog\nCall first\nRing twice\n\nBye";
    expect(saved).toEqual([
      ["reason", expect.objectContaining({ reason: clean })],
      ["cancelReason", expect.objectContaining({ cancelReason: clean })],
    ]);
  });

  it("Given letters of other languages and whole emoji, when they are in any of these fields, then they pass", () => {
    const text = "José Иван דנה محمد 王芳 👩‍🔧 😀";
    const all = [partNames, typeNames, searches, customerTexts, reasons].flatMap(Object.entries);

    const parsed = all.map(([name, parse]) => [name, JSON.stringify((parse as Parse)(text).data)]);

    expect(parsed).toEqual(all.map(([name]) => [name, expect.stringContaining(text)]));
  });

  it("Given a saved close whose part name has a tab, when an answer with it is parsed, then it passes", () => {
    const close = {
      result: "done",
      closedAt: "2026-12-14T16:00:00.000Z",
      closedBy: TECH,
      cancelReason: null,
      money: {
        amountCents: 20_000,
        parts: [part("Dead\tbolt")],
        partsCents: 500,
        paymentMethod: "cash",
        paidTo: "tech",
        techPercent: 35,
        techShareCents: 7325,
        businessShareCents: 12_675,
        balanceChangeCents: -12_675,
      },
    };

    const answer = closeSchema.safeParse(close);

    expect(answer.data).toEqual(close);
  });
});

const line = (text: string) => ({ text, quantity: 1, unitCents: 500 });
const feedback = { text: "Hi", screen: "me/help", appVersion: "1.0.0", device: "iPhone" };

const amountReasons: Record<string, Parse> = {
  handBackJob: (reason) => handBackJob.body.safeParse({ businessId: BUSINESS, reason }),
  correctJobAmount: (reason) =>
    correctJobAmount.body.safeParse({ businessId: BUSINESS, amountCents: 100, reason }),
};
const priced = {
  createEstimate: createEstimate.body,
  editEstimate: editEstimate.body,
  createInvoice: createInvoice.body,
  editInvoice: editInvoice.body,
};
const notes: Record<string, Parse> = {
  createFixRequest: (note) =>
    createFixRequest.body.safeParse({ businessId: BUSINESS, reason: "wrong_price", note }),
  ...Object.fromEntries(
    Object.entries(priced).map(([id, body]) => [
      id,
      (note: string) => body.safeParse({ businessId: BUSINESS, note }),
    ]),
  ),
};
const lineTexts: Record<string, Parse> = Object.fromEntries(
  Object.entries(priced).map(([id, body]) => [
    id,
    (text: string) => body.safeParse({ businessId: BUSINESS, lines: [line(text)] }),
  ]),
);
const feedbackTexts: Record<string, Parse> = {
  text: (text) => sendFeedback.body.safeParse({ ...feedback, text }),
};
const feedbackFields: Record<string, Parse> = {
  screen: (screen) => sendFeedback.body.safeParse({ ...feedback, screen }),
  device: (device) => sendFeedback.body.safeParse({ ...feedback, device }),
};
const names: Record<string, Parse> = {
  createBusiness: (name) =>
    createBusiness.body.safeParse({
      id: BUSINESS,
      name,
      timeZone: "America/Chicago",
      tradePack: "locksmith",
    }),
  updateBusinessDetails: (name) => updateBusinessDetails.body.safeParse({ name }),
  createInvite: (name) =>
    createInvite.body.safeParse({ businessId: BUSINESS, phone: "+19295550133", name }),
  signUp: (name) =>
    signUp.body.safeParse({
      email: "sam@example.com",
      code: "123456",
      password: "blue-van-keys-42",
      name,
    }),
};

describe("odd characters in the texts left (B571)", () => {
  it("Given a control character other than a tab or line break, or half a surrogate pair, in the reason, when `handBackJob` or `correctJobAmount` is parsed, then it fails on `reason`", () => {
    const said = answers(amountReasons, NOT_IN_TEXT);

    expect(said).toEqual(refusedOn(amountReasons, NOT_IN_TEXT, () => "reason"));
  });

  it("Given the same in the note, when `createFixRequest`, or an estimate or invoice create or edit is parsed, then it fails on `note`", () => {
    const said = answers(notes, NOT_IN_TEXT);

    expect(said).toEqual(refusedOn(notes, NOT_IN_TEXT, () => "note"));
  });

  it("Given the same in the text, when `sendFeedback` is parsed, then it fails on `text`", () => {
    const said = answers(feedbackTexts, NOT_IN_TEXT);

    expect(said).toEqual(refusedOn(feedbackTexts, NOT_IN_TEXT, () => "text"));
  });

  it("Given a reason, note or feedback text with tabs, `\\n`, `\\r\\n` and `\\r`, when it is parsed, then it passes and every line break is `\\n`", () => {
    const typed = "Gate\t42\nDog\r\nCall first\rRing twice";
    const all = [amountReasons, notes, feedbackTexts].flatMap(Object.entries) as [string, Parse][];

    const saved = all.map(([name, parse]) => [name, JSON.stringify(parse(typed).data)]);

    const clean = JSON.stringify("Gate\t42\nDog\nCall first\nRing twice");
    expect(saved).toEqual(all.map(([name]) => [name, expect.stringContaining(clean)]));
  });

  it("Given any control character or half a surrogate pair inside an estimate or invoice line's text, when it is parsed, then it fails on `lines.0.text`", () => {
    const said = answers(lineTexts, ANY);

    expect(said).toEqual(refusedOn(lineTexts, ANY, () => "lines.0.text"));
  });

  it("Given the same inside `screen` or `device`, when `sendFeedback` is parsed, then it fails on that field", () => {
    const said = answers(feedbackFields, ANY);

    expect(said).toEqual(refusedOn(feedbackFields, ANY, (field) => field));
  });

  it("Given the same inside a name, when `createBusiness`, `updateBusinessDetails`, `createInvite` or `signUp` is parsed, then it fails on `name`", () => {
    const said = answers(names, ANY);

    expect(said).toEqual(refusedOn(names, ANY, () => "name"));
  });

  it("Given letters of other languages and whole emoji, when they are in any of these fields, then they pass", () => {
    const text = "José דנה 王芳 👩‍🔧 😀";
    const all = [amountReasons, notes, lineTexts, feedbackTexts, feedbackFields, names].flatMap(
      Object.entries,
    ) as [string, Parse][];

    const parsed = all.map(([name, parse]) => [name, JSON.stringify(parse(text).data)]);

    expect(parsed).toEqual(all.map(([name]) => [name, expect.stringContaining(text)]));
  });

  it("Given a blank hand-back or correction reason, when it is parsed, then it still fails; a null, left out or empty fix request note still passes", () => {
    const blank = Object.values(amountReasons).map((parse) => parse(" \r\n\t ").success);
    const body = { businessId: BUSINESS, reason: "wrong_price" };

    const noNote = [{ note: null }, {}, { note: "" }].map(
      (note) => createFixRequest.body.safeParse({ ...body, ...note }).success,
    );

    expect(blank).toEqual([false, false]);
    expect(noNote).toEqual([true, true, true]);
  });

  it("Given a saved fix request note, estimate, invoice, business name, invite name or member name with a control character or half an emoji, when an answer with it is parsed, then it passes", () => {
    const old = "Dead\u0007bolt \ud83d";
    const saved = { lines: [{ ...line(old), totalCents: 500 }], note: old };

    const parsed = [
      fixRequestSchema.shape.note.safeParse(old),
      estimateSchema.pick({ lines: true, note: true }).safeParse(saved),
      invoiceSchema.pick({ lines: true, note: true }).safeParse(saved),
      businessDetailsSchema.shape.name.safeParse(old),
      pendingInviteSchema.shape.name.safeParse(old),
      teamMemberSchema.shape.name.safeParse(old),
    ].map((one) => one.success);

    expect(parsed).toEqual([true, true, true, true, true, true]);
  });
});
