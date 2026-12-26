// Test support (B485): a fake API that keeps one job's estimate the way the real one answers, and ways to
// find, type and press on the estimate page. A test changes the world, or puts its own answer in place of a
// route's. Spec: agent-os/specs/2026-12-24-0643-phone-estimates
//
// Assumed (from shape.md; the words are the web's):
// - `screens/EstimateScreen.tsx` has `EstimateScreen({ businessId, jobId })`; `components/EstimateCard.tsx` has
//   `EstimateCard({ businessId, jobId, status })`. Keys come from `randomUUID` of expo-crypto
// - a field is found by what a screen reader says (`accessibilityLabel`, else `label`): "Item 2", "Quantity of
//   {item}", "Price of {item}", "Tax", "Valid for (days)", "Note to customer". An item with no words is "Item 2"
// - "Remove {item}" and "Done" are in the open item; a row says the item, "2 × $45.00" and the total
// - Send asks in the shared `Dialog`, an answer in the card's place; both have Confirm and Cancel
// - the leave check is a `Dialog` with "Keep editing" and "Leave without saving", held by `usePreventRemove`
import { type Estimate, estimateLimits, type JobDetail, type JobWork } from "@jovi/shared";
import { type Node, open, type Page, seen, settle } from "../../../test/screen.fake";

export const A = "0193b6a0-7c00-7000-8000-00000000000a";
export const B = "0193b6a0-7c00-7000-8000-00000000000b";
export const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
export const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
export const OTHER_PERSON = "0193b6a0-7c00-7000-8000-0000000000a8";
export const EMAIL = "sarah.miller@example.com";
/** 2:10 PM on 2026-12-22 in Chicago. */
export const NOW = "2026-12-22T20:10:00.000Z";
/** Dec 22 in Chicago, already Dec 23 in UTC. */
export const SENT_AT = "2026-12-23T03:00:00.000Z";
/** Jan 21 in Chicago, already Jan 22 in UTC. */
export const VALID_UNTIL = "2027-01-22T03:00:00.000Z";
export const FAILED_AT = "2026-12-22T19:30:00.000Z";
export const OWNER = ["job.view_all", "job.close", "job.update_status", "customer.view"];
export const TECH = ["job.accept", "job.update_status", "job.close"];

type Body = Record<string, unknown>;
export type Input = { params?: Body; query?: Body; body?: Body; idempotencyKey?: string };
type Answer = (input: Input) => unknown;
type Line = { text: string; quantity: number; unitCents: number };

export const good = (value: unknown) => ({ ok: true, value });
export const refused = (status: number, code: string) => ({
  ok: false,
  status,
  error: { code, message: "" },
});
/** What the client answers when the API can't be reached: no status. */
export const offline = () => ({
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
});
/** An answer the test lets go later. */
export function late() {
  let release: (value: unknown) => void = () => undefined;
  const answer = new Promise((resolve) => {
    release = resolve;
  });
  return { answer: () => answer, release: (value: unknown) => release(value) };
}

export const LINES: Line[] = [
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

let made = 500;
/** The design's estimate E-1007: a draft with a total of $469.81. */
export function estimate(
  parts: Partial<Omit<Estimate, "lines">> & { lines?: Line[] } = {},
): Estimate {
  made += 1;
  const { lines = LINES, taxBasisPoints = 825, ...rest } = parts;
  const isSent = rest.status !== undefined && rest.status !== "draft";
  const isDecided = rest.status === "approved" || rest.status === "declined";
  return {
    id: `0193b6a0-7c00-7000-8000-${String(made).padStart(12, "0")}`,
    businessId: A,
    jobId: JOB,
    number: 1007,
    version: 1,
    previousVersionId: null,
    status: "draft",
    validDays: estimateLimits.defaultValidDays,
    note: "Old locks taken away.",
    createdAt: "2026-12-22T18:00:00.000Z",
    updatedAt: "2026-12-22T18:00:00.000Z",
    sentAt: isSent ? SENT_AT : null,
    validUntil: isSent ? VALID_UNTIL : null,
    emailFailedAt: null,
    emailWaitsUntil: null,
    emailChanged: false,
    decidedAt: isDecided ? SENT_AT : null,
    decidedHow: isDecided ? "email_link" : null,
    decidedBy: null,
    ...priced(lines, taxBasisPoints),
    ...rest,
  };
}
/** Version 1 with `status`, and the draft of version 2 that fixes it. */
export function twoVersions(first: Partial<Estimate>, second: Parameters<typeof estimate>[0] = {}) {
  const one = estimate(first as Parameters<typeof estimate>[0]);
  return [one, estimate({ version: 2, previousVersionId: one.id, ...second })];
}

const jobParts = {
  id: JOB,
  number: 1042,
  businessId: A,
  urgent: false,
  scheduledAt: "2026-12-22T23:15:00.000Z",
  createdAt: "2026-12-22T14:00:00.000Z",
  leadSource: null,
  jobTypeId: "0193b6a0-7c00-7000-8000-0000000000e1",
  durationMinutes: 60,
  quotedPriceCents: null,
};

export function fakeApi() {
  let ticks = 0;
  let keys = 0;
  const calls: { id: string; input: Input }[] = [];
  const world = {
    /** Versions of the job's estimate, oldest first. */
    estimates: [] as Estimate[],
    jobStatus: "accepted" as JobDetail["status"],
    rate: 825 as number | null,
    /** The job's own rate (B720). */
    jobRate: null as number | null,
    email: EMAIL as string | null,
  };
  const tick = () => {
    ticks += 1;
    return new Date(Date.parse("2026-12-22T19:00:00.000Z") + ticks * 1000).toISOString();
  };
  const newest = () => world.estimates.at(-1) as Estimate;
  const put = (next: Estimate) => {
    const at = world.estimates.findIndex((one) => one.id === next.id);
    if (at < 0) world.estimates.push(next);
    else world.estimates[at] = next;
    return good({ estimate: next });
  };
  const changed = (from: Estimate, body: Body): Estimate => ({
    ...from,
    ...priced(
      (body.lines as Line[] | undefined) ?? from.lines,
      (body.taxBasisPoints as number | undefined) ?? from.taxBasisPoints,
    ),
    validDays: (body.validDays as number | undefined) ?? from.validDays,
    note: body.note === undefined ? from.note : (body.note as string) || null,
    updatedAt: tick(),
  });
  const isClosed = () => world.jobStatus === "done" || world.jobStatus === "canceled";
  /** A write on one version: gone, or its job is closed, as the API answers first. */
  const onOne =
    (write: (found: Estimate, body: Body) => unknown): Answer =>
    ({ params, body = {} }) => {
      const found = world.estimates.find((one) => one.id === params?.estimateId);
      if (!found) return refused(404, "not_found");
      return isClosed() ? refused(409, "job_closed") : write(found, body);
    };
  const isOld = (found: Estimate, body: Body) =>
    body.updatedAt !== undefined && body.updatedAt !== found.updatedAt;

  const real: Record<string, Answer> = {
    getBusinessTimeZone: () => good({ timeZone: "America/Chicago" }),
    getBusinessTaxRate: () => good({ taxBasisPoints: world.rate }),
    getJobDetail: () =>
      good({
        job: {
          ...jobParts,
          taxBasisPoints: world.jobRate,
          status: world.jobStatus,
          jobType: {
            name: "Lock change",
            icon: "lock",
            priceMinCents: null,
            priceMaxCents: null,
            durationMinutes: 60,
          },
          techId: null,
          techName: null,
          jobPercent: null,
          customer: {
            id: CUSTOMER,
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
        } satisfies JobDetail,
      }),
    getJobWork: () =>
      good({
        job: {
          ...jobParts,
          taxBasisPoints: world.jobRate,
          status: world.jobStatus,
          customerId: CUSTOMER,
          techId: seen.userId,
          address: "12 Oak St",
          notes: null,
          customFields: {},
          stuck: false,
        },
        jobType: { name: "Lock change", icon: "lock" },
        customFieldList: [],
        // Should the API ever hold it: a tech must not see it.
        customer: { name: "Sarah Miller", phone: "+13125550142", email: world.email },
      } satisfies JobWork),
    getCustomer: () =>
      good({
        customer: {
          id: CUSTOMER,
          businessId: A,
          name: "Sarah Miller",
          phone: "+13125550142",
          email: world.email,
          pastJobCount: 0,
          spentCents: 0,
          lastAddress: "12 Oak St",
          lastJob: null,
          createdAt: "2026-12-01T15:00:00.000Z",
        },
      }),
    getJobEstimate: () =>
      world.estimates.length > 0 ? good({ estimate: newest() }) : refused(404, "not_found"),
    getEstimate: ({ params }) => {
      const found = world.estimates.find((one) => one.id === params?.estimateId);
      return found ? good({ estimate: found }) : refused(404, "not_found");
    },
    createEstimate: ({ body = {} }) => {
      if (isClosed()) return refused(409, "job_closed");
      if (world.estimates.length > 0) return refused(409, "estimate_exists");
      return put(changed(estimate({ lines: [], taxBasisPoints: 0, note: null }), body));
    },
    editEstimate: onOne((found, body) => {
      if (found.status !== "draft") return refused(409, "estimate_frozen");
      return isOld(found, body) ? refused(409, "estimate_changed") : put(changed(found, body));
    }),
    sendEstimate: onOne((found, body) => {
      if (found.status !== "draft") return refused(409, "estimate_frozen");
      if (isOld(found, body)) return refused(409, "estimate_changed");
      if (found.lines.length === 0) return refused(422, "no_lines");
      if (!world.email) return refused(422, "no_customer_email");
      const sentParts = { sentAt: SENT_AT, validUntil: VALID_UNTIL, updatedAt: tick() };
      return put({ ...found, status: "sent", ...sentParts });
    }),
    // `updatedAt` stays, as the API keeps it (B532).
    resendEstimate: onOne((found) => {
      if (found.status !== "sent") return refused(409, "already_decided");
      if (!world.email) return refused(422, "no_customer_email");
      return put({ ...found, emailFailedAt: null, emailChanged: false });
    }),
    reviseEstimate: onOne((found) => {
      if (found.id !== newest().id) return refused(409, "not_newest");
      const { lines, taxBasisPoints, note } = found;
      const next = { version: found.version + 1, previousVersionId: found.id, updatedAt: tick() };
      return put(estimate({ lines, taxBasisPoints, note, ...next }));
    }),
    decideEstimateByHand: onOne((found, body) => {
      if (found.totalCents !== body.totalCents) return refused(409, "total_changed");
      if (isOld(found, body)) return refused(409, "estimate_changed");
      return put({
        ...found,
        status: body.decision as "approved" | "declined",
        decidedAt: SENT_AT,
        decidedHow: body.how as Estimate["decidedHow"],
        updatedAt: tick(),
      });
    }),
  };
  const routes: Record<string, Answer> = { ...real };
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
    /** What a test may replace; `real` keeps the first answers. */
    routes,
    real,
    calls,
    newest,
    sentTo,
    keysOf: (id: string) => sentTo(id).map((one) => one.idempotencyKey),
    writes: () => calls.filter(({ id }) => /^(create|edit|send|resend|revise|decide)/.test(id)),
    reads: () => sentTo("getJobEstimate").length,
    /** Another person saves the draft. */
    savedByAnother: (lines: Line[] = [{ text: "Their line", quantity: 1, unitCents: 1100 }]) =>
      put(changed(newest(), { lines })),
  };
}
export type Api = ReturnType<typeof fakeApi>;

let nextKey = () => "";
/** For `vi.mock("expo-crypto", ...)`. */
export const crypto = () => ({ randomUUID: () => nextKey() });

// The app has no @types/node, so type just the fs call we use.
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as { existsSync(path: URL): boolean };

async function part(path: string, name: string): Promise<(props: object) => unknown> {
  if (!fs.existsSync(new URL(path, import.meta.url))) {
    throw new Error(`there is no ${name} in features/estimates yet`);
  }
  const all = (await import(/* @vite-ignore */ path)) as Record<string, unknown>;
  return all[name] as (props: object) => unknown;
}

const drawn = (type: unknown, props: object) => () => ({
  $$typeof: Symbol.for("react.transitional.element"),
  type,
  key: null,
  props,
});

/** The estimate page, as its route opens it. */
export async function openEstimate(ids = { businessId: A, jobId: JOB }): Promise<Page> {
  const screen = await part("./screens/EstimateScreen.tsx", "EstimateScreen");
  // A page that went back is gone; one that is held up asks first.
  seen.router.back.mockImplementation(() => {
    if (seen.guard.on) seen.guard.ask({ data: { action: { type: "GO_BACK" } } });
    else seen.dispatch({ type: "GO_BACK" });
  });
  return open(drawn(screen, ids));
}
/** The Estimate card, as both job pages draw it. */
export async function openCard(status: JobDetail["status"] = "accepted"): Promise<Page> {
  const card = await part("./components/EstimateCard.tsx", "EstimateCard");
  return open(drawn(card, { businessId: A, jobId: JOB, status }));
}

/** How many times the person really went back. */
export const timesLeft = () => seen.dispatch.mock.calls.length;
export async function goBack() {
  seen.router.back();
  await settle();
}

/** Every query is read again, as when the app comes back to the front. */
export async function readAgain() {
  void (seen.client as { refetchQueries(): Promise<void> }).refetchQueries();
  await settle();
}

// --- What is on the page. ---

type Part = Exclude<Node, string>;
const wordsOf = (node: Node): string[] =>
  typeof node === "string" ? [node] : node.kids.flatMap(wordsOf);
const spoken = ({ props }: Part) =>
  String(props["aria-label"] ?? props.accessibilityLabel ?? props.label ?? "");

export type FieldName = "text" | "quantity" | "price" | "tax" | "validDays" | "note";
const FIELDS: Record<FieldName, RegExp> = {
  text: /^Item \d+$/,
  quantity: /^Quantity of /,
  price: /^Price of /,
  tax: /^Tax\b/,
  validDays: /^Valid for\b/,
  note: /^Note to customer\b/,
};
const fields = (page: Page) =>
  page.all().filter(({ props }) => typeof props.onChangeText === "function");
const find = (page: Page, name: FieldName) =>
  fields(page).filter((one) => FIELDS[name].test(spoken(one)));

/** Whether a form shows at all. */
export const hasFields = (page: Page) => fields(page).length > 0;
/** What a screen reader calls every field. */
export const fieldNames = (page: Page) => fields(page).map(spoken);
/** One value per field of this kind that is open: an item's fields show only in the open one. */
export const valuesOf = (page: Page, name: FieldName) =>
  find(page, name).map(({ props }) => props.value);
export const errorOf = (page: Page, name: FieldName) => find(page, name)[0]?.props.error;

export async function type(page: Page, name: FieldName, text: string) {
  const [field] = find(page, name);
  if (!field) throw new Error(`no field ${name}: ${page.text()}`);
  (field.props.onChangeText as (typed: string) => void)(text);
  await settle();
}
/** Types one item into the open one. */
export async function fillItem(page: Page, text: string, quantity: string, price: string) {
  await type(page, "text", text);
  await type(page, "quantity", quantity);
  await type(page, "price", price);
}

const buttons = (page: Page, label: string) =>
  page
    .all()
    .filter(
      (one) =>
        typeof one.props.onPress === "function" &&
        (spoken(one) === label || wordsOf(one).includes(label)),
    );
/** True: it is off; false: it works; undefined: there is none. */
export const isOff = (page: Page, label: string): boolean | undefined => {
  const [button] = buttons(page, label);
  return button && Boolean(button.props.disabled || button.props.loading);
};

/** The words of the open dialog; "" when none is open. */
export const dialog = (page: Page) =>
  page
    .all()
    .filter((one) => one.type === "Dialog")
    .flatMap(wordsOf)
    .join(" ");
/** Something asks to confirm: the dialog of Send, or the check of an answer. */
export const asks = (page: Page) => isOff(page, "Confirm") !== undefined;

type Pick = { value: unknown; label: string };
/** Picks "By phone" and the like, whether chips or rows. */
export async function pickWay(page: Page, label: string) {
  for (const { props } of page.all()) {
    // ChoiceChips and Segmented take their choices as a list.
    const choices = (props.choices ?? props.options) as Pick[] | undefined;
    const choice = Array.isArray(choices) && choices.find((one) => one.label === label);
    if (!choice) continue;
    ((props.onPick ?? props.onValueChange) as (value: unknown) => void)(choice.value);
    return settle();
  }
  await page.press(label);
}

/** The same action once more: Try again, or Confirm of a check that stayed open. */
export const tryAgain = (page: Page) =>
  page.press(isOff(page, "Try again") === undefined ? "Confirm" : "Try again");

const isReadOut = ({ type, props }: Part) =>
  /^(alert|status)$/.test(String(props.accessibilityRole ?? props.role)) ||
  /^(polite|assertive)$/.test(String(props.accessibilityLiveRegion ?? props["aria-live"])) ||
  (type === "FormNote" && (props.tone === "error" || props.announce === true)) ||
  type === "Dialog";
/** What a screen reader says by itself when it comes. */
export const readOut = (page: Page) => page.all().filter(isReadOut).flatMap(wordsOf).join(" ");
