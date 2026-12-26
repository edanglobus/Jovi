// Test support (B563): a fake API that keeps one job's invoice the way the real one answers
// (contract/invoices.ts), and ways to open the page and the card. A test changes the world, or puts its own
// answer in place of a route's. Spec: agent-os/specs/2026-12-26-0430-phone-invoices
import type { Invoice, JobDetail, PaymentMethod } from "@jovi/shared";
import { bad, good, open, type Page, seen, settle } from "../../../test/screen.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
export const EMAIL = "sarah.miller@example.com";
/** 2:10 PM on 2026-12-22 in Chicago. */
export const NOW = "2026-12-22T20:10:00.000Z";
/** Dec 22 in Chicago, already Dec 23 in UTC. */
export const SENT_AT = "2026-12-23T03:00:00.000Z";
export const PDF_LINK = "https://files.example.com/invoice?token=secret";
export const OWNER = [
  "job.view_all",
  "job.close",
  "customer.view",
  "job.change_amount_after_close",
];
export const offline = () => bad("service_unavailable");

type Body = Record<string, unknown>;
type Input = { params?: Body; query?: Body; body?: Body; idempotencyKey?: string };
type Line = { text: string; quantity: number; unitCents: number };

const LINES: Line[] = [
  { text: "Rekey cylinder", quantity: 2, unitCents: 4500 },
  { text: "Smart lock", quantity: 1, unitCents: 24_900 },
  { text: "Install labor", quantity: 1, unitCents: 9500 },
];

function priced(lines: Line[], taxBasisPoints: number) {
  const rows = lines.map((one) => ({ ...one, totalCents: one.quantity * one.unitCents }));
  const subtotalCents = rows.reduce((sum, one) => sum + one.totalCents, 0);
  const taxCents = Math.round((subtotalCents * taxBasisPoints) / 10_000);
  const totalCents = subtotalCents + taxCents;
  return { lines: rows, subtotalCents, taxBasisPoints, taxCents, totalCents };
}

let made = 700;
/** The design's invoice 1042: sent, unpaid, $469.81. */
export function invoice(parts: Partial<Omit<Invoice, "lines">> & { lines?: Line[] } = {}): Invoice {
  made += 1;
  const { lines = LINES, taxBasisPoints = 825, status = "sent", ...rest } = parts;
  const isDraft = status === "draft";
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId: A,
    jobId: JOB,
    number: 1042,
    version: 1,
    previousVersionId: null,
    status,
    estimateNumber: null,
    from: { name: "Bright Home Services", phone: null, address: null },
    billTo: { name: "Sarah Miller", address: "12 Oak St" },
    sentTo: isDraft ? null : EMAIL,
    ...priced(lines, taxBasisPoints),
    note: "Thank you.",
    createdAt: "2026-12-22T18:00:00.000Z",
    updatedAt: "2026-12-22T18:00:00.000Z",
    sentAt: isDraft ? null : SENT_AT,
    emailFailedAt: null,
    emailWaitsUntil: null,
    paidAt: status === "paid" ? SENT_AT : null,
    paymentMethod: status === "paid" ? "cash" : null,
    wentOutPaid: false,
    ...rest,
  };
}
/** Version 1 with `first`, and the draft of version 2 that fixes it. */
export function twoVersions(first: Partial<Invoice> = {}): Invoice[] {
  const one = invoice(first as Parameters<typeof invoice>[0]);
  return [one, invoice({ status: "draft", version: 2, previousVersionId: one.id })];
}

export const jobOf = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1042,
  businessId: A,
  status: "arrived",
  urgent: false,
  scheduledAt: "2026-12-22T23:15:00.000Z",
  createdAt: "2026-12-22T14:00:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  jobType: {
    name: "Lock change",
    icon: "lock",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 60,
  },
  techId: null,
  techName: null,
  quotedPriceCents: null,
  jobPercent: null,
  customer: {
    id: "0193b6a0-7c00-7000-8000-0000000000d1",
    name: "Sarah Miller",
    phone: "+13125550142",
    address: "12 Oak St",
    notes: null,
  },
  customFieldList: [],
  timeline: [],
  openOffers: [],
  declinedTechIds: [],
  givenBack: null,
  ...parts,
});

let nextKey = () => "";
/** For `vi.mock("expo-crypto", ...)`. */
export const crypto = () => ({ randomUUID: () => nextKey() });

/** What the phone's share sheet got. For `vi.mock("../shell", ...)`. */
export const files = { downloads: [] as string[][], shared: [] as string[][], fails: false };
export const shareDeviceNow = () => ({
  downloadFile: async (url: string, name: string) => {
    if (files.fails) throw new Error("no file");
    files.downloads.push([url, name]);
    return `file://cache/${name}`;
  },
  share: async (uri: string, type: string) => void files.shared.push([uri, type]),
});

export function fakeApi() {
  let ticks = 0;
  let keys = 0;
  const calls: { id: string; input: Input }[] = [];
  const world = {
    /** Versions of the job's invoice, oldest first. */
    invoices: [] as Invoice[],
    job: jobOf(),
    email: EMAIL as string | null,
    /** How the job was paid at its close. */
    closedWith: "card" as PaymentMethod,
  };
  Object.assign(files, { downloads: [], shared: [], fails: false });
  const tick = () => {
    ticks += 1;
    return new Date(Date.parse("2026-12-22T19:00:00.000Z") + ticks * 1000).toISOString();
  };
  const answer = (next: Invoice) => good({ invoice: next });
  const put = (next: Invoice) => {
    const at = world.invoices.findIndex((one) => one.id === next.id);
    if (at < 0) world.invoices.push(next);
    else world.invoices[at] = next;
    return answer(next);
  };
  const current = () =>
    world.invoices.find(({ status }) => status === "paid") ?? world.invoices.at(-1);
  const changed = (from: Invoice, body: Body): Invoice => ({
    ...from,
    ...priced(body.lines as Line[], body.taxBasisPoints as number),
    note: (body.note as string) || null,
    updatedAt: tick(),
  });
  const onOne =
    (write: (found: Invoice, body: Body) => unknown) =>
    ({ params, body = {} }: Input) => {
      const found = world.invoices.find((one) => one.id === params?.invoiceId);
      return found ? write(found, body) : bad("not_found", 404);
    };
  const draftOnly = (write: (found: Invoice, body: Body) => unknown) =>
    onOne((found, body) => {
      if (found.status !== "draft") return bad("invoice_frozen", 409);
      if (body.updatedAt !== found.updatedAt) return bad("invoice_changed", 409);
      return write(found, body);
    });
  const paidParts = (way: unknown) => ({
    status: "paid" as const,
    paidAt: SENT_AT,
    paymentMethod: way as PaymentMethod,
  });

  const routes: Record<string, (input: Input) => unknown> = {
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getJobDetail: () => good({ job: world.job }),
    getCustomer: () => good({ customer: { email: world.email } }),
    getJobMoney: () => good({ money: { paymentMethod: world.closedWith } }),
    getJobInvoice: () => {
      const now = current();
      return now ? answer(now) : bad("not_found", 404);
    },
    getInvoice: onOne(answer),
    getInvoicePdf: () => good({ url: PDF_LINK, expiresAt: SENT_AT }),
    createInvoice: () =>
      world.invoices.length > 0
        ? bad("invoice_exists", 409)
        : put(invoice({ status: "draft", note: null })),
    editInvoice: draftOnly((found, body) => put(changed(found, body))),
    sendInvoice: draftOnly((found, { paymentMethod }) => {
      if (!world.email) return bad("no_customer_email", 422);
      const before = world.invoices.find((one) => one.id === found.previousVersionId);
      if (before) put({ ...before, status: "replaced" });
      const sentParts = { sentAt: SENT_AT, sentTo: world.email, updatedAt: tick() };
      const how = paymentMethod ? paidParts(paymentMethod) : { status: "sent" as const };
      return put({ ...found, ...sentParts, ...how });
    }),
    resendInvoice: onOne((found) =>
      found.wentOutPaid ? bad("sent_as_paid", 409) : put({ ...found, emailFailedAt: null }),
    ),
    reviseInvoice: onOne((found) => {
      const { lines, taxBasisPoints, note, version, id } = found;
      const next = { version: version + 1, previousVersionId: id, status: "draft" as const };
      return put(invoice({ lines, taxBasisPoints, note, ...next }));
    }),
    payInvoice: onOne((found, body) => {
      if (found.status === "paid") return bad("invoice_paid", 409);
      return put({ ...found, ...paidParts(body.paymentMethod), updatedAt: tick() });
    }),
    undoInvoicePaid: onOne((found) => {
      if (found.status !== "paid") return bad("invoice_not_paid", 409);
      const parts = { paidAt: null, paymentMethod: null, updatedAt: tick() };
      return put({ ...found, status: "sent", ...parts });
    }),
  };
  const copy = (value: unknown) => JSON.parse(JSON.stringify(value)) as unknown;
  seen.api = async (id, input) => {
    calls.push({ id, input: copy(input) as Input });
    const route = routes[id];
    if (!route) throw new Error(`the fake has no route ${id}`);
    return copy(await route(input as Input));
  };
  nextKey = () => {
    keys += 1;
    return `0193b6a0-7c00-4000-8000-${String(keys).padStart(12, "0")}`;
  };
  const sentTo = (id: string) => calls.filter((one) => one.id === id).map(({ input }) => input);
  return {
    world,
    /** What a test may replace. */
    routes,
    calls,
    sentTo,
    keysOf: (id: string) => sentTo(id).map((one) => one.idempotencyKey),
    writes: () =>
      calls
        .map(({ id }) => id)
        .filter((id) => /^(create|edit|send|resend|revise|pay|undo)/.test(id)),
    /** One route fails until the function it gives is called. */
    breaks(id: string, how: () => unknown = offline) {
      const real = routes[id] as (input: Input) => unknown;
      routes[id] = how;
      return () => {
        routes[id] = real;
      };
    },
    /** A write lands, but its answer gets lost once. */
    losesAnswerOf(id: string) {
      const real = routes[id] as (input: Input) => unknown;
      routes[id] = (input) => {
        real(input);
        routes[id] = real;
        return offline();
      };
    },
    savedByAnother: () => {
      const draft = world.invoices.at(-1) as Invoice;
      const lines = [{ text: "Their line", quantity: 1, unitCents: 1100 }];
      put(changed(draft, { lines, taxBasisPoints: 0, note: "Theirs" }));
    },
  };
}
export type Api = ReturnType<typeof fakeApi>;

const drawn = (type: unknown, props: object) => () => ({
  $$typeof: Symbol.for("react.transitional.element"),
  type,
  key: null,
  props,
});

/** The invoice page, as its route opens it. */
export async function openInvoice(ids = { businessId: A, jobId: JOB }): Promise<Page> {
  const { InvoiceScreen } = await import("./screens/InvoiceScreen");
  seen.router.back.mockImplementation(() => {
    if (seen.guard.on) seen.guard.ask({ data: { action: { type: "GO_BACK" } } });
    else seen.dispatch({ type: "GO_BACK" });
  });
  return open(drawn(InvoiceScreen, ids));
}
/** The Invoice card, as both job pages draw it. */
export async function openCard(job = jobOf()): Promise<Page> {
  const { InvoiceCard } = await import("./components/InvoiceCard");
  return open(drawn(InvoiceCard, { businessId: A, job }));
}

/** Every query is read again, as when the app comes back to the front. */
export async function readAgain() {
  void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
  await settle();
}

/** True: it is off; false: it works; undefined: there is none. */
export function isOff(page: Page, label: string): boolean | undefined {
  const button = page
    .all()
    .find(({ props, kids }) => typeof props.onPress === "function" && kids.includes(label));
  return button && Boolean(button.props.disabled || button.props.loading);
}
/** Two presses before the page can draw again: the second lands on a button that still looks on. */
export async function pressTogether(page: Page, first: string, second = first) {
  const presses = [first, second].map((label) => {
    const button = page
      .all()
      .find(({ props, kids }) => typeof props.onPress === "function" && kids.includes(label));
    if (!button || button.props.disabled) throw new Error(`nothing to press says "${label}"`);
    return button.props.onPress as () => void;
  });
  for (const press of presses) press();
  await settle();
}
/** What the open check says; undefined when none is open. */
export const check = (page: Page) => page.parts("Dialog")[0];
/** How many times the person really went back. */
export const timesLeft = () => seen.dispatch.mock.calls.length;
export async function goBack() {
  seen.router.back();
  await settle();
}
