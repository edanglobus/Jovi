// The invoice page (B336) in happy-dom: invoices kept the way the real API answers them
// (contract/invoices.ts), on the router, API and signed in person of estimate-page.fake.tsx.
// Never shipped. A test file mocks "../../api" with `fakeApi` from here and
// "../auth/hooks/use-session" with `fakeSession` from estimate-session.fake.ts.
// Assumed markup:
// - the title is the page's <h1>; the version's status is the first Badge on the page
// - buttons by their words (`ACTIONS`, "See version 1", "Try again")
// - Payment and History are `SideCard`s: `role="group"` named by their heading
// - a check is `role="alertdialog"` with "Confirm" and "Cancel"; marking paid has "Cash" and so on
// - news, banners and refusals are in a live region: `role="status"`, `role="alert"` or `aria-live`
import type { Invoice, PaymentMethod } from "@jovi/shared";
import { vi } from "vitest";
import {
  A,
  addRoutes,
  setUp as basicSetUp,
  tearDown as basicTearDown,
  button,
  client,
  DESIGN_LINES,
  EMAIL,
  estimate,
  failed,
  host,
  type Input,
  JOB,
  named,
  OWNER,
  ok,
  open,
  SENT_AT,
  sentTo,
  server,
  signedIn,
  words,
} from "./estimate-page.fake";

export * from "./estimate-page.fake";

/** May also undo a paid mark. */
export const FULL_OWNER = [...OWNER, "job.change_amount_after_close"];
export const invoiceUrl = (jobId = JOB) => `/jobs/${jobId}/invoice`;
/** 3:12 PM and 3:14 PM on Dec 22 in Chicago. */
export const MADE_AT = "2026-12-22T21:12:00.000Z";
export const EMAILED_AT = "2026-12-22T21:14:00.000Z";
/** 4:05 PM on Dec 22 in Chicago. */
export const PAID_AT = "2026-12-22T22:05:00.000Z";
/** 3:20 PM on Dec 22 in Chicago. */
export const FAILED_AT = "2026-12-22T21:20:00.000Z";
export const TOTAL = "$469.81";

let made = 700;
/** The design's invoice, number 1031 (the job is 1042): sent, unpaid, $469.81. */
export function invoice(parts: Partial<Invoice> = {}): Invoice {
  made += 1;
  const status = parts.status ?? "sent";
  const isDraft = status === "draft";
  const { lines, subtotalCents, taxBasisPoints, taxCents, totalCents } = estimate({
    lines: DESIGN_LINES,
  });
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId: A,
    jobId: JOB,
    number: 1031,
    version: 1,
    previousVersionId: null,
    status,
    estimateNumber: null,
    from: {
      name: "Bright Home Services",
      phone: "+15125550100",
      address: {
        street: "100 Congress Ave",
        unit: null,
        city: "Austin",
        region: "TX",
        postalCode: "78701",
        country: "US",
      },
    },
    billTo: { name: "Sarah Miller", address: "77 Billing Rd, Austin, TX 78701" },
    sentTo: isDraft ? null : EMAIL,
    lines,
    subtotalCents,
    taxBasisPoints,
    taxCents,
    totalCents,
    note: "Thank you for your business.",
    createdAt: MADE_AT,
    updatedAt: MADE_AT,
    sentAt: isDraft ? null : EMAILED_AT,
    emailFailedAt: null,
    paidAt: status === "paid" ? PAID_AT : null,
    paymentMethod: status === "paid" ? "cash" : null,
    wentOutPaid: false,
    ...parts,
  };
}
/** Version 2 as a draft over `first`. */
export const draftOver = (first: Invoice, parts: Partial<Invoice> = {}) =>
  invoice({ status: "draft", version: 2, previousVersionId: first.id, ...parts });

/** Versions of the job's invoice, oldest first. */
export const store = { invoices: [] as Invoice[] };
export const last = () => store.invoices.at(-1) as Invoice;
let ticks = 0;
/** Changes a kept invoice, as the API or another person does. */
export function change(id: string, parts: Partial<Invoice>): Invoice {
  const at = store.invoices.findIndex((one) => one.id === id);
  ticks += 1;
  const updatedAt = new Date(Date.parse(PAID_AT) + ticks * 1000).toISOString();
  const next = { ...(store.invoices[at] as Invoice), updatedAt, ...parts };
  store.invoices[at] = next;
  return next;
}

const isErased = (one: Invoice) => one.status !== "draft" && one.sentTo === null;
const isPaid = () => store.invoices.some((one) => one.status === "paid");
/** A route on one invoice: 404 when there is none. */
const over = (answer: (found: Invoice, input: Input) => unknown) => (input: Input) => {
  const found = store.invoices.find((one) => one.id === input.params?.invoiceId);
  return found ? answer(found, input) : failed(404, "not_found");
};
const saved = (id: string, parts: Partial<Invoice>) => ok({ invoice: change(id, parts) });

let links = 0;
addRoutes({
  getJobInvoice: () => {
    const found = store.invoices.find((one) => one.status === "paid") ?? store.invoices.at(-1);
    return found ? ok({ invoice: found }) : failed(404, "not_found");
  },
  getInvoice: over((found) => ok({ invoice: found })),
  getInvoicePdf: over((found) => {
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (isErased(found)) return failed(404, "not_found");
    links += 1;
    return ok({ url: pdfUrl(links), expiresAt: "2026-12-22T20:11:00.000Z" });
  }),
  resendInvoice: over((found) => {
    if (isErased(found)) return failed(404, "not_found");
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (found.status === "replaced") return failed(409, "invoice_replaced");
    if (found.wentOutPaid) return failed(409, "sent_as_paid");
    return saved(found.id, { emailFailedAt: null });
  }),
  payInvoice: over((found, { body }) => {
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (found.status === "replaced") return failed(409, "invoice_replaced");
    if (isPaid()) return failed(409, "invoice_paid");
    return saved(found.id, {
      status: "paid",
      paidAt: PAID_AT,
      paymentMethod: body?.paymentMethod as PaymentMethod,
      wentOutPaid: false,
    });
  }),
  undoInvoicePaid: over((found) => {
    if (found.status !== "paid") return failed(409, "invoice_not_paid");
    return saved(found.id, {
      status: "sent",
      paidAt: null,
      paymentMethod: null,
      wentOutPaid: found.paidAt === found.sentAt,
    });
  }),
  reviseInvoice: over((found) => {
    if (isErased(found)) return failed(404, "not_found");
    if (server.jobStatus === "canceled") return failed(409, "job_canceled");
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (isPaid()) return failed(409, "invoice_paid");
    if (found.id !== last().id) return failed(409, "not_newest");
    store.invoices.push(draftOver(found, { version: found.version + 1 }));
    return ok({ invoice: last() });
  }),
  sendInvoice: over((found) => {
    if (server.jobStatus === "canceled") return failed(409, "job_canceled");
    if (found.status !== "draft") return failed(409, "invoice_frozen");
    if (isPaid()) return failed(409, "invoice_paid");
    if (found.lines.length === 0) return failed(422, "no_lines");
    if (!server.email) return failed(422, "no_customer_email");
    if (found.previousVersionId) {
      change(found.previousVersionId, {
        status: "replaced",
        emailFailedAt: null,
        wentOutPaid: false,
      });
    }
    return saved(found.id, { status: "sent", sentAt: SENT_AT, sentTo: server.email });
  }),
});

const PDF_HOST = "https://files.example.test/invoice.pdf";
const pdfUrl = (count: number) => `${PDF_HOST}?token=secret-${count}`;
export const PDF_SECRET = "token=secret-";
/** Every signed link that was opened: nobody could see it, and the app stayed in its tab. */
export let opened: { href: string; hidden: boolean; newTab: boolean }[] = [];
export const linkLeft = () => document.querySelector(`a[href^="${PDF_HOST}"]`) !== null;
/** All the page's cache holds now, as text. */
export const cached = () =>
  JSON.stringify([
    client
      .getQueryCache()
      .getAll()
      .map((one) => [one.queryKey, one.state.data]),
    client
      .getMutationCache()
      .getAll()
      .map((one) => [one.state.data, one.state.variables]),
  ]);

/** Call in `beforeEach`. */
export function setUp() {
  basicSetUp();
  store.invoices = [];
  opened = [];
  signedIn({ businesses: { [A]: FULL_OWNER } });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const href = this.getAttribute("href") ?? "";
    if (!href.startsWith(PDF_HOST)) {
      this.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
      return;
    }
    opened.push({
      href,
      hidden: this.style.display === "none" || this.hidden === true,
      newTab: this.target === "_blank",
    });
  });
}
/** Call in `afterEach`. */
export function tearDown() {
  basicTearDown();
  vi.restoreAllMocks();
}

/** Opens the page over these versions, with nothing sent or answered before. */
export async function openWith(page: Parameters<typeof open>[0], ...versions: Invoice[]) {
  store.invoices = versions;
  server.sent = [];
  server.answers = {};
  await open(page, invoiceUrl());
}

export const invoiceReads = () => sentTo("getJobInvoice").length + sentTo("getInvoice").length;
export const invoiceAsks = () => server.sent.filter((one) => /Invoice/.test(one.id));
const WRITES = [
  "createInvoice",
  "editInvoice",
  "sendInvoice",
  "reviseInvoice",
  "payInvoice",
  "undoInvoicePaid",
  "resendInvoice",
];
export const invoiceWrites = () => server.sent.filter((one) => WRITES.includes(one.id));
export const keysOf = (id: string) => sentTo(id).map((one) => one.idempotencyKey);

export const ACTIONS = [
  "Download PDF",
  "Resend",
  "Mark as paid",
  "Undo paid",
  "Make a new version",
  "Send by email",
];
/** The actions the page shows now, in the order of `ACTIONS`. */
export const offered = () => ACTIONS.filter((name) => button(name));
/** Of those, the ones that can be pressed. */
export const pressable = () => offered().filter((name) => !button(name)?.disabled);

/** The status of the version on the page. */
export const badge = () =>
  words(host.querySelector('[aria-hidden="true"][class*="-status-"]')?.parentElement);
export const cardOf = (title: string) =>
  [...host.querySelectorAll<HTMLElement>('[role="group"]')].find(
    (one) => words(one.querySelector("h2")) === title,
  );
const regions = () => [
  ...document.querySelectorAll<HTMLElement>('[role="status"], [role="alert"], [aria-live]'),
];
/** What the live regions say. */
export const news = () => regions().map(words).filter(Boolean).join(" ");
/** The banner about an email that didn't go out. */
export const emailBanner = () =>
  regions().find((one) => /email (didn.t|did not) go out/i.test(words(one)));
export const inBanner = (name: string) => {
  const banner = emailBanner();
  return banner ? named(banner, name) : undefined;
};
