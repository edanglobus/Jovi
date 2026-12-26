// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552). The texts the routes take in
// beside a job's own (those are in jobs.test.ts, B524): part names, job type names, search, reasons.
// The rest, at the end: agent-os/specs/2026-12-24-0430-clean-text-left (B571).
import { describe, expect, it } from "vitest";
import {
  addJobType,
  businessDetailsSchema,
  businessLogoSchema,
  cancelJob,
  closeJob,
  closeSchema,
  confirmPasswordReset,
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
  logInWithPassword,
  pendingInviteSchema,
  previewJobClose,
  queueJobsExport,
  requestPasswordReset,
  savedFilterSchema,
  saveFilters,
  searchCustomers,
  searchJobs,
  searchJobsTable,
  sendFeedback,
  signUp,
  startBusinessLogo,
  suggestAddresses,
  suggestBusinessPlaces,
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

// Spec: agent-os/specs/2026-12-24-0911-odd-characters-last (B595).
const address = {
  street: "1 Main St",
  unit: "4B",
  city: "Austin",
  region: "TX",
  postalCode: "78701",
};
const addressParts = ["street", "unit", "city", "region", "postalCode"] as const;
const googlePlace = { placeId: "ChIJ_one", name: "Key Pro", address: "1 Main St" };
const details = (body: object) => updateBusinessDetails.body.safeParse(body);

const addressTexts: Record<string, Parse> = Object.fromEntries(
  addressParts.map((part) => [
    `address.${part}`,
    (text: string) => details({ address: { ...address, country: "US", [part]: text } }),
  ]),
);
const placeTexts: Record<string, Parse> = Object.fromEntries(
  (["name", "address"] as const).map((part) => [
    `googlePlace.${part}`,
    (text: string) => details({ googlePlace: { ...googlePlace, [part]: text } }),
  ]),
);
const searchTexts: Record<string, Parse> = {
  suggestBusinessPlaces: (text) => suggestBusinessPlaces.body.safeParse({ text, sessionToken: ID }),
  suggestAddresses: (text) =>
    suggestAddresses.body.safeParse({ businessId: BUSINESS, text, sessionToken: ID }),
};
const loginNames: Record<string, Parse> = {
  logInWithPassword: (name) => logInWithPassword.body.safeParse({ name, password: "x" }),
  requestPasswordReset: (name) => requestPasswordReset.body.safeParse({ name }),
  confirmPasswordReset: (name) =>
    confirmPasswordReset.body.safeParse({ name, code: "123456", password: "blue-van-keys-42" }),
};
const filterName: Record<string, Parse> = {
  saveFilters: (name) =>
    saveFilters.body.safeParse({
      businessId: BUSINESS,
      name,
      filters: { paymentMethods: ["cash"] },
    }),
};
const logoName: Record<string, Parse> = {
  startBusinessLogo: (fileName) =>
    startBusinessLogo.body.safeParse({ id: ID, fileName, mimeType: "image/png", sizeBytes: 10 }),
};
const lastInputs = [addressTexts, placeTexts, searchTexts, loginNames, filterName, logoName];

describe("odd characters in the last inputs (B595)", () => {
  it("Given an odd character inside `street`, `unit`, `city`, `region` or `postalCode`, when `updateBusinessDetails` is parsed, then it fails on that part of `address`", () => {
    const said = answers(addressTexts, ANY);

    expect(said).toEqual(refusedOn(addressTexts, ANY, (field) => field));
  });

  it("Given the same inside the Google place's name or address, when `updateBusinessDetails` is parsed, then it fails on `googlePlace.name` or `googlePlace.address`", () => {
    const said = answers(placeTexts, ANY);

    expect(said).toEqual(refusedOn(placeTexts, ANY, (field) => field));
  });

  it("Given the same inside the text, when `suggestBusinessPlaces` or `suggestAddresses` is parsed, then it fails on `text`", () => {
    const said = answers(searchTexts, ANY);

    expect(said).toEqual(refusedOn(searchTexts, ANY, () => "text"));
  });

  it("Given the same inside the login name, when `logInWithPassword`, `requestPasswordReset` or `confirmPasswordReset` is parsed, then it fails on `name`", () => {
    const said = answers(loginNames, ANY);

    expect(said).toEqual(refusedOn(loginNames, ANY, () => "name"));
  });

  it("Given the same inside the name, when `saveFilters` is parsed, then it fails on `name`", () => {
    const said = answers(filterName, ANY);

    expect(said).toEqual(refusedOn(filterName, ANY, () => "name"));
  });

  it("Given the same inside the file name, when `startBusinessLogo` is parsed, then it fails on `fileName`", () => {
    const said = answers(logoName, ANY);

    expect(said).toEqual(refusedOn(logoName, ANY, () => "fileName"));
  });

  it("Given letters of other languages and whole emoji, when they are in any of these fields, then they pass", () => {
    const text = "José דנה 王芳 😀";
    const all = lastInputs.flatMap(Object.entries) as [string, Parse][];

    const parsed = all.map(([name, parse]) => [name, JSON.stringify(parse(text).data)]);

    expect(parsed).toEqual(all.map(([name]) => [name, expect.stringContaining(text)]));
  });

  it("Given a tab or line break only at the ends, when any of these fields is parsed, then it passes trimmed", () => {
    const all = lastInputs.flatMap(Object.entries) as [string, Parse][];

    const parsed = all.map(([name, parse]) => [
      name,
      JSON.stringify(parse("\t\r\nDead bolt\n\t").data),
    ]);

    expect(parsed).toEqual(all.map(([name]) => [name, expect.stringContaining('"Dead bolt"')]));
  });

  it("Given a null or blank unit, and a null place address, when `updateBusinessDetails` is parsed, then it still passes", () => {
    const units = [null, "  ", "\t"].map(
      (unit) => details({ address: { ...address, country: "US", unit } }).success,
    );

    const noPlaceAddress = details({ googlePlace: { ...googlePlace, address: null } }).success;

    expect([...units, noPlaceAddress]).toEqual([true, true, true, true]);
  });

  it("Given a saved address, Google place, filter name or logo file name with an odd character, when an answer with it is parsed, then it passes", () => {
    const old = "Dead\u0007bolt \ud83d";
    const saved = {
      address: { ...address, street: old, unit: old, country: "US" },
      googlePlace: { ...googlePlace, name: old, address: old },
    };

    const parsed = [
      businessDetailsSchema.pick({ address: true, googlePlace: true }).safeParse(saved),
      savedFilterSchema.shape.name.safeParse(old),
      businessLogoSchema.shape.fileName.safeParse(old),
    ].map((one) => one.success);

    expect(parsed).toEqual([true, true, true]);
  });
});
