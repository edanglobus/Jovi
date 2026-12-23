// Spec: agent-os/specs/2026-12-23-2045-job-text-and-lock-guard (B552). The texts the routes take in
// beside a job's own (those are in jobs.test.ts, B524): part names, job type names, search, reasons.
import { describe, expect, it } from "vitest";
import {
  addJobType,
  cancelJob,
  closeJob,
  closeSchema,
  editCustomer,
  editJobType,
  exportJobs,
  previewJobClose,
  queueJobsExport,
  searchCustomers,
  searchJobs,
  searchJobsTable,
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
const ANY = [...NOT_LINES, "\t", "\n", "\r", "\r\n", ...HALVES];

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
