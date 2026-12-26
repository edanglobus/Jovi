// The invoice page (B336, B562) in happy-dom: invoices kept the way the real API answers them
// (contract/invoices.ts), on the router, API and signed in person of estimate-page.fake.tsx.
// Never shipped. A test file mocks "../../api" with `fakeApi` from here and
// "../auth/hooks/use-session" with `fakeSession` from estimate-session.fake.ts.
// Assumed markup:
// - the title is the page's <h1>; the version's status is the first Badge on the page
// - buttons by their words (`ACTIONS`, "See version 1", "Try again")
// - Payment and History are `SideCard`s: `role="group"` named by their heading
// - a check is `role="alertdialog"` with "Confirm" and "Cancel"; marking paid has "Cash" and so on
// - the check of B591 has "Keep invoice" and "Cancel invoice", or "Keep draft" and "Delete draft"
// - History has "See invoice 1031" per canceled invoice, and the same words back to the current one
// - a draft's form has the fields of estimate-page.fake.tsx, without `validDays`; "Send to" is a `SideCard`
// - the check of a send has a `role="radio"` per way it was paid, "Not paid yet" first
// - news, banners and refusals are in a live region: `role="status"`, `role="alert"` or `aria-live`
import type { Invoice, JobDetail, PaymentMethod } from "@jovi/shared";
import { act } from "react";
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
  goOnline,
  host,
  type Input,
  JOB,
  named,
  OWNER,
  ok,
  open,
  press,
  real,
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
/** 4:30 PM on Dec 22 in Chicago. */
export const CANCELED_AT = "2026-12-22T22:30:00.000Z";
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
    emailWaitsUntil: null,
    paidAt: status === "paid" ? PAID_AT : null,
    paymentMethod: status === "paid" ? "cash" : null,
    wentOutPaid: false,
    ...parts,
  };
}
/** Version 2 as a draft over `first`. */
export const draftOver = (first: Invoice, parts: Partial<Invoice> = {}) =>
  invoice({ status: "draft", version: 2, previousVersionId: first.id, ...parts });

/** As the API answers a canceled one (B591). */
export const canceledInvoice = (parts: Partial<Invoice> = {}) =>
  invoice({ status: "replaced", canceledAt: CANCELED_AT, ...parts });

/** Every version of the job's invoices, oldest first. */
export const store = {
  invoices: [] as Invoice[],
  /** What the API copies into a new invoice, over the design's lines and tax. */
  starts: {} as Partial<Invoice>,
};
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
/** The version getJobInvoice answers: the paid one, else the newest of the highest number. */
const current = () =>
  store.invoices.find((one) => one.status === "paid") ??
  [...store.invoices].sort((a, b) => a.number - b.number || a.version - b.version).at(-1);
/** As the API answers it: with the job's other canceled invoices, highest number first (B591). */
const seen = (one: Invoice): Invoice => ({
  ...one,
  canceledAt: one.canceledAt ?? null,
  canceledInvoices: store.invoices
    .filter(({ number, canceledAt }) => canceledAt && number !== one.number)
    .sort((a, b) => b.number - a.number)
    .map(({ id, number }) => ({ id, number })),
});
/** A route on one invoice: 404 when there is none. */
const over = (answer: (found: Invoice, input: Input) => unknown) => (input: Input) => {
  const found = store.invoices.find((one) => one.id === input.params?.invoiceId);
  return found ? answer(found, input) : failed(404, "not_found");
};
const saved = (id: string, parts: Partial<Invoice>) => ok({ invoice: seen(change(id, parts)) });

/** The API's amounts for these lines and tax. */
function amounts({ lines, taxBasisPoints }: Pick<Invoice, "lines" | "taxBasisPoints">) {
  const { subtotalCents, taxCents, totalCents, ...rest } = estimate({ lines, taxBasisPoints });
  return { lines: rest.lines, taxBasisPoints, subtotalCents, taxCents, totalCents };
}

/** Another save since the person saw it: the API's `invoice_changed` (B570). Left out, no check. */
const isStale = (found: Invoice, { body }: Input) =>
  body?.updatedAt !== undefined && body.updatedAt !== found.updatedAt;
/** Sends that worked, by Idempotency-Key: a repeat answers the invoice as it is now. */
const sends = new Map<string, string>();
/** Cancels and deletes that worked, by Idempotency-Key (B591). */
const cancels = new Map<string, string>();

/** Deletes a draft (null), or cancels an unpaid version, in the order of the API's refusals. */
function cancelInvoice(input: Input) {
  const { params, body, idempotencyKey = "" } = input;
  const asked = JSON.stringify([params, body]);
  const before = cancels.get(idempotencyKey);
  if (before !== undefined && before !== asked) return failed(409, "idempotency_key_reused");
  const found = store.invoices.find((one) => one.id === params?.invoiceId);
  if (before !== undefined) return ok({ invoice: found ? seen(found) : null });
  if (!found) return failed(404, "not_found");
  if (found.canceledAt) return failed(409, "invoice_canceled");
  if (found.status === "paid") return failed(409, "invoice_paid");
  if (found.status === "replaced") return failed(409, "invoice_replaced");
  if (body?.updatedAt !== found.updatedAt) return failed(409, "invoice_changed");
  if (store.invoices.some((one) => one.previousVersionId === found.id)) {
    return failed(409, "not_newest");
  }
  cancels.set(idempotencyKey, asked);
  if (found.status === "draft") {
    store.invoices = store.invoices.filter((one) => one.id !== found.id);
    return ok({ invoice: null });
  }
  return saved(found.id, {
    status: "replaced",
    canceledAt: CANCELED_AT,
    emailFailedAt: null,
    emailWaitsUntil: null,
    wentOutPaid: false,
  });
}

let links = 0;
addRoutes({
  getJobInvoice: () => {
    const found = current();
    return found ? ok({ invoice: seen(found) }) : failed(404, "not_found");
  },
  getInvoice: over((found) => ok({ invoice: seen(found) })),
  cancelInvoice,
  getInvoicePdf: over((found) => {
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (isErased(found)) return failed(404, "not_found");
    links += 1;
    return ok({ url: pdfUrl(links), expiresAt: "2026-12-22T20:11:00.000Z" });
  }),
  resendInvoice: over((found) => {
    if (isErased(found)) return failed(404, "not_found");
    if (found.canceledAt) return failed(409, "invoice_canceled");
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (found.status === "replaced") return failed(409, "invoice_replaced");
    if (found.wentOutPaid) return failed(409, "sent_as_paid");
    return saved(found.id, { emailFailedAt: null });
  }),
  payInvoice: over((found, { body }) => {
    if (found.canceledAt) return failed(409, "invoice_canceled");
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
    if (found.canceledAt) return failed(409, "invoice_canceled");
    if (found.status === "draft") return failed(409, "invoice_draft");
    if (isPaid()) return failed(409, "invoice_paid");
    if (found.id !== last().id) return failed(409, "not_newest");
    const { lines, subtotalCents, taxBasisPoints, taxCents, totalCents, note } = found;
    const copied = { lines, subtotalCents, taxBasisPoints, taxCents, totalCents, note };
    store.invoices.push(draftOver(found, { version: found.version + 1, ...copied }));
    return ok({ invoice: seen(last()) });
  }),
  createInvoice: () => {
    if (server.jobStatus === "canceled") return failed(409, "job_canceled");
    // A canceled invoice's older versions are replaced, and don't count.
    if (store.invoices.some((one) => one.status !== "replaced")) {
      return failed(409, "invoice_exists");
    }
    const number = 1 + Math.max(1030, ...store.invoices.map((one) => one.number));
    store.invoices.push(invoice({ status: "draft", number, ...store.starts }));
    return ok({ invoice: seen(last()) });
  },
  editInvoice: over((found, input) => {
    const { body = {} } = input;
    if (server.jobStatus === "canceled") return failed(409, "job_canceled");
    if (found.status !== "draft") return failed(409, "invoice_frozen");
    if (isPaid()) return failed(409, "invoice_paid");
    if (isStale(found, input)) return failed(409, "invoice_changed");
    // Only the changes: `updatedAt` in the body is what the person saw, never saved.
    const { updatedAt: _seen, ...changes } = body as Partial<Invoice>;
    const next = { ...found, ...changes };
    return saved(found.id, { ...amounts(next), note: next.note || null });
  }),
  sendInvoice: over((found, input) => {
    const { body, idempotencyKey } = input;
    const asked = JSON.stringify([found.id, body]);
    const before = sends.get(idempotencyKey ?? "");
    if (before === asked) return ok({ invoice: found });
    if (before !== undefined) return failed(409, "idempotency_key_reused");
    if (server.jobStatus === "canceled") return failed(409, "job_canceled");
    if (found.status !== "draft") return failed(409, "invoice_frozen");
    if (isPaid()) return failed(409, "invoice_paid");
    if (found.lines.length === 0) return failed(422, "no_lines");
    if (isStale(found, input)) return failed(409, "invoice_changed");
    if (!server.email) return failed(422, "no_customer_email");
    if (idempotencyKey) sends.set(idempotencyKey, asked);
    if (found.previousVersionId) {
      change(found.previousVersionId, {
        status: "replaced",
        emailFailedAt: null,
        emailWaitsUntil: null,
        wentOutPaid: false,
      });
    }
    const paymentMethod = body?.paymentMethod as PaymentMethod | undefined;
    return saved(found.id, {
      status: paymentMethod ? "paid" : "sent",
      sentAt: SENT_AT,
      sentTo: server.email,
      paidAt: paymentMethod ? SENT_AT : null,
      paymentMethod: paymentMethod ?? null,
    });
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
  store.starts = {};
  sends.clear();
  cancels.clear();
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
  // While the page still listens, or a failed offline test leaves the next ones offline.
  goOnline();
  basicTearDown();
  vi.restoreAllMocks();
}

/** Opens the page over these versions, with nothing sent or answered before. */
export const openWith = (page: Page, ...versions: Invoice[]) => openOver(page, {}, ...versions);
type Page = Parameters<typeof open>[0];
/** The same, with a test's own answers from the first read on. */
export async function openOver(page: Page, answers: typeof server.answers, ...versions: Invoice[]) {
  store.invoices = versions;
  server.sent = [];
  server.answers = answers;
  await open(page, invoiceUrl());
}
/** The job as answered once its customer is erased, or to a person without `customer.view`. */
export const jobWithoutCustomer = (input: Input) => {
  const { value } = real("getJobDetail", input) as { value: { job: JobDetail } };
  return ok({ job: { ...value.job, customer: null } });
};

export const invoiceReads = () => sentTo("getJobInvoice").length + sentTo("getInvoice").length;
export const invoiceAsks = () => server.sent.filter((one) => /Invoice/.test(one.id));
const WRITES = [
  "createInvoice",
  "editInvoice",
  "sendInvoice",
  "reviseInvoice",
  "payInvoice",
  "undoInvoicePaid",
  "cancelInvoice",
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
/** Which of the two B591 buttons the page offers. */
export const cancelOffers = () => ["Cancel invoice", "Delete draft"].filter((name) => button(name));
/** Of those, the ones that can be pressed. */
export const pressable = () => offered().filter((name) => !button(name)?.disabled);

export const isOff = (name: string) => button(name)?.disabled;
export const removeButton = (item: string) =>
  [...host.querySelectorAll("button")].find((one) => {
    const name = one.getAttribute("aria-label") ?? words(one);
    return name.includes("Remove") && name.includes(item);
  });
/** As a keyboard does: the button has the focus when it is pressed. */
export async function pressFocused(name: string) {
  act(() => button(name)?.focus());
  await press(button(name));
}
/** The browser asks before closing when the event's default is prevented. */
export function browserAsks() {
  const event = new Event("beforeunload", { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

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
/** The banner with these words. */
export const bannerOf = (text: RegExp) => regions().find((one) => text.test(words(one)));
/** The banner about an email that didn't go out. */
export const emailBanner = () => bannerOf(/email (didn.t|did not) go out/i);
export const inBanner = (name: string) => {
  const banner = emailBanner();
  return banner ? named(banner, name) : undefined;
};
