// Spec: agent-os/specs/2026-12-18-2300-web-owner-correction (B240, Web). The jobs page with its
// hooks in happy-dom: the job drawer's Money card and correction, what it asks the API and sends.
// No network: getApi is a fake; the signed in person is a fake. Assumed markup: the amount is a
// TextField labeled "New amount"; buttons "Save correction", "Cancel", "Try again".
import type { JobListItem } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../../test/jobs-table.fake";
import { JobsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  routes: [] as string[],
  searches: 0,
  details: 0,
  previews: [] as Record<string, unknown>[],
  /** The preview's answer; null keeps it loading. */
  preview: null as null | ((query: Record<string, unknown>) => unknown),
  saves: [] as { params: unknown; body: unknown; idempotencyKey: unknown }[],
  save: (): unknown => undefined,
  job: null as unknown,
  /** More jobs listed after api.job (B267: another job's drawer). */
  more: [] as unknown[],
}));
/** The detail's, the preview's and the save's fake answers, apart so the fake call stays simple. */
function previewCall(input: Record<string, Record<string, unknown>>) {
  api.previews.push({ ...input.params, ...input.query });
  return api.preview ? api.preview(input.query ?? {}) : new Promise(() => undefined);
}
function detailCall() {
  api.details += 1;
  return {
    ok: true,
    value: {
      job: {
        id: JOB,
        number: 1043,
        businessId: A,
        // As the row: the panel shows the status of the detail (B469).
        status: (api.job as JobListItem).status,
        urgent: false,
        scheduledAt: null,
        createdAt: "2026-12-12T15:00:00.000Z",
        leadSource: null,
        jobType: {
          name: "Water heater repair",
          icon: "wrench",
          priceMinCents: null,
          priceMaxCents: null,
        },
        techId: DANI,
        techName: "Dani",
        customer: null,
        timeline: [],
        customFieldList: [],
        openOffers: [],
        declinedTechIds: [],
        givenBack: null,
        quotedPriceCents: null,
        durationMinutes: 60,
      },
    },
  };
}
function saveCall(input: Record<string, Record<string, unknown>>) {
  api.saves.push({
    params: input.params,
    body: input.body,
    idempotencyKey: (input as { idempotencyKey?: unknown }).idempotencyKey,
  });
  return api.save();
}
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      api.routes.push(String(route.id));
      if (route.id === "getCalendar") {
        return {
          ok: true,
          value: {
            timeZone: "America/Chicago",
            from: input.query?.from,
            days: 1,
            techs: [{ id: DANI, name: "Dani" }],
            jobs: [],
          },
        };
      }
      if (route.id === "getJobDetail") return detailCall();
      if (route.id === "previewJobCorrection") return previewCall(input);
      if (route.id === "correctJobAmount") return saveCall(input);
      if (route.id !== "searchJobsTable") return { ok: false, error: { code: "not_found" } };
      api.searches += 1;
      return { ok: true, value: tablePage([api.job, ...api.more] as JobListItem[]) };
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses, useUserId: () => null }));

const doneJob = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: JOB,
  businessId: A,
  number: 1043,
  status: "done",
  urgent: false,
  jobType: { name: "Water heater repair", icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "John Reed",
  address: "1 Main St",
  techId: DANI,
  techName: "Dani",
  start: "2026-12-12T16:00:00.000Z",
  closedAt: "2026-12-12T18:30:00.000Z",
  amountCents: 42000,
  paymentMethod: "cash",
  unpaidInvoice: null,
  ...parts,
});

const split = (amount: number, tech: number, business: number, keeps: number) => ({
  amountCents: amount,
  techShareCents: tech,
  businessShareCents: business,
  businessKeepsCents: keeps,
});
/** The API's split for this job: parts first, then 35% to Dani (rounded toward zero). */
const splitOf = (amount: number) => {
  const cut = Math.trunc(((amount - 6000) * 35) / 100);
  return split(amount, cut, amount - cut, amount - 6000 - cut);
};
/** The design's job: $420 cash, $60 parts of the business, 35%; $380 splits 112 / 268. */
const previewAnswer = (query: Record<string, unknown>): Answer => ({
  ok: true,
  value: {
    preview: {
      techPercent: 35,
      partsCents: 6000,
      paidTo: "tech",
      now: split(42000, 12600, 29400, 23400),
      after: query.amountCents === undefined ? null : splitOf(Number(query.amountCents)),
    },
  },
});

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open() {
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <JobsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (one: Element) => one.textContent?.replace(/\s+/g, " ").trim() ?? "";
const button = (name: string) =>
  [...document.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const amountBox = () =>
  [...document.querySelectorAll("label")]
    .find((label) => words(label).startsWith("New amount"))
    ?.querySelector("input") ?? null;

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

const reasonBox = () =>
  [...document.querySelectorAll("label")]
    .find((label) => words(label).startsWith("Reason"))
    ?.querySelector("input, textarea") ?? null;

async function typeReason(text: string) {
  const input = reasonBox();
  if (!input) throw new Error("no reason box");
  const proto = input instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
  const setValue = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const REASON = "Customer paid for a second lock";

async function typeAmount(text: string) {
  const input = amountBox();
  if (!input) throw new Error("no amount box");
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  // The preview is asked after the search's debounce.
  await act(async () => {
    await vi.advanceTimersByTimeAsync(300);
  });
  await settle();
}

/** The job rows, without the bands. */
const rows = () =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].filter(
    (one) => !one.querySelector("th"),
  );

async function openJob() {
  await open();
  await press(rows()[0]);
}

/** The form is behind the panel's button (B374). */
async function openForm() {
  await openJob();
  await press(button("Correct the amount"));
}

/** After a save or Cancel the panel shows the job; the form opens again with empty boxes. */
async function emptyFormAgain() {
  expect(amountBox()).toBeNull();
  await press(button("Correct the amount"));
  expect(amountBox()?.value).toBe("");
  expect((reasonBox() as HTMLInputElement | null)?.value).toBe("");
}

beforeEach(() => {
  vi.useFakeTimers();
  api.routes.length = 0;
  api.searches = 0;
  api.details = 0;
  api.previews.length = 0;
  api.preview = previewAnswer;
  api.saves.length = 0;
  api.save = () => ({ ok: true, value: {} });
  api.job = doneJob();
  api.more = [];
  auth.businesses = { [A]: ["job.view_all", "job.change_amount_after_close"] };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("job drawer correction", () => {
  it("Given a done job and the owner holds job.change_amount_after_close, when its drawer opens, then the Money card shows Closed <date> by <tech> · <method>, Customer paid, Parts, Tech share <percent>% and <tech> gets, and the Correct the amount card shows", async () => {
    await openForm();

    expect(api.previews[0]).toEqual({ jobId: JOB, businessId: A });
    expect(shown()).toContain("Money");
    expect(shown()).toContain("Closed Dec 12, 12:30 PM by Dani · Cash");
    expect(shown()).toContain("Customer paid$420.00");
    expect(shown()).toContain("Parts$60.00");
    expect(shown()).toContain("Tech share35%");
    expect(shown()).toContain("Dani gets$126.00");
    expect(shown()).toContain("Correct the amount");
    expect(amountBox()).not.toBeNull();
  });

  it("Given a job not done, or an owner without job.change_amount_after_close, when the drawer opens, then no Money card, correction or Save correction shows", async () => {
    api.job = doneJob({
      status: "arrived",
      closedAt: null,
      amountCents: null,
      paymentMethod: null,
    });
    await openJob();
    expect(shown()).not.toContain("Correct the amount");
    expect(button("Save correction")).toBeUndefined();
    act(() => root.unmount());
    root = createRoot(host);

    api.job = doneJob();
    auth.businesses = { [A]: ["job.view_all"] };
    await openJob();

    expect(shown()).not.toContain("Correct the amount");
    expect(button("Save correction")).toBeUndefined();
    expect(api.routes).not.toContain("previewJobCorrection");
  });

  it('Given a new amount, when the preview answers, then the lines read "<tech> gets $126.00 → $112.00" and "Business keeps $234.00 → $208.00"', async () => {
    await openForm();

    await typeAmount("$380.00");

    expect(api.previews.at(-1)).toEqual({ jobId: JOB, businessId: A, amountCents: 38000 });
    expect(shown()).toContain("Dani gets$126.00 → $112.00");
    expect(shown()).toContain("Business keeps$234.00 → $208.00");
    expect(shown()).toContain("Adds a correction line to Dani's balance.");
  });

  it("Given no amount, an invalid amount, or the saved amount, when the drawer shows, then Save correction is off", async () => {
    await openForm();
    expect(button("Save correction")?.hasAttribute("disabled")).toBe(true);

    await typeAmount("ten");
    expect(button("Save correction")?.hasAttribute("disabled")).toBe(true);

    await typeAmount("420");
    expect(button("Save correction")?.hasAttribute("disabled")).toBe(true);

    await typeAmount("380");
    await typeReason(REASON);
    expect(button("Save correction")?.hasAttribute("disabled")).toBe(false);
  });

  it("Given a valid new amount, when the owner presses Save correction, then correctJobAmount is sent once with the business, the cents and an Idempotency-Key, and on success the jobs list and the drawer read again and the amount box clears", async () => {
    await openForm();
    await typeAmount("380");
    await typeReason(REASON);
    const searches = api.searches;
    const details = api.details;
    const previews = api.previews.length;

    await press(button("Save correction"));

    expect(api.saves).toHaveLength(1);
    expect(api.saves[0]).toMatchObject({
      params: { jobId: JOB },
      body: { businessId: A, amountCents: 38000 },
    });
    expect(String(api.saves[0]?.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
    expect(api.searches).toBeGreaterThan(searches);
    expect(api.details).toBeGreaterThan(details);
    expect(api.previews.length).toBeGreaterThan(previews);
    await emptyFormAgain();
  });

  it("Given a save that failed, when the owner presses Save again with the same amount, then the same Idempotency-Key is sent and the typed amount is kept; a changed amount gets a new key", async () => {
    api.save = () => ({ ok: false, error: { code: "internal_error" } });
    await openForm();
    await typeAmount("380");
    await typeReason(REASON);

    await press(button("Save correction"));
    expect(shown()).toContain("The correction didn't save. Try again.");
    expect(amountBox()?.value).toBe("380");
    await press(button("Save correction"));
    await typeAmount("390");
    await press(button("Save correction"));

    const keys = api.saves.map((one) => one.idempotencyKey);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[0]);
  });

  it("Given a save answered 409 illegal_status_change or 404, when shown, then the drawer says the job can't be corrected now", async () => {
    api.save = () => ({ ok: false, error: { code: "illegal_status_change" } });
    await openForm();
    await typeAmount("380");
    await typeReason(REASON);

    await press(button("Save correction"));

    expect(shown()).toContain("This job can't be corrected now.");
  });

  it("Given the preview is loading or failed, when shown, then the card shows the loading line, or the error with Try again", async () => {
    api.preview = null;
    await openForm();
    expect(shown()).toContain("Loading the money…");
    act(() => root.unmount());
    root = createRoot(host);

    let fail = true;
    api.preview = (query) =>
      fail ? { ok: false, error: { code: "internal_error" } } : previewAnswer(query);
    await openForm();
    expect(shown()).toContain("The money couldn't load");
    fail = false;
    await press(button("Try again"));

    expect(shown()).toContain("Customer paid$420.00");
  });

  it("Given Cancel, when pressed, then the form closes, the panel shows the job again and nothing is sent", async () => {
    await openForm();
    await typeAmount("380");

    await press(button("Cancel"));

    expect(amountBox()).toBeNull();
    expect(button("Correct the amount")).toBeDefined();
    expect(api.saves).toHaveLength(0);
    await emptyFormAgain();
  });
});

// Spec: agent-os/specs/2026-12-19-0026-correction-reason (B259, Web)
describe("job drawer correction reason", () => {
  it('Given the correction card, when it shows, then there is a "Reason" box under New amount with the hint "<tech> sees this reason." and it takes at most 300 characters', async () => {
    await openForm();

    const reason = reasonBox();
    const amount = amountBox();

    expect(reason).not.toBeNull();
    expect(reason?.getAttribute("maxlength")).toBe("300");
    expect(shown()).toContain("Dani sees this reason.");
    expect(
      amount && reason
        ? amount.compareDocumentPosition(reason) & Node.DOCUMENT_POSITION_FOLLOWING
        : 0,
    ).toBeTruthy();
  });

  it("Given a valid new amount and a blank reason, when the card shows, then Save correction is off; with a reason typed it is on", async () => {
    await openForm();
    await typeAmount("380");

    await typeReason("   ");
    const blank = button("Save correction")?.hasAttribute("disabled");
    await typeReason(REASON);
    const typed = button("Save correction")?.hasAttribute("disabled");

    expect(blank).toBe(true);
    expect(typed).toBe(false);
  });

  it("Given Save correction, when pressed, then `correctJobAmount` is sent with the cents, the trimmed reason and an `Idempotency-Key`, and on success the amount and reason boxes clear", async () => {
    await openForm();
    await typeAmount("380");
    await typeReason(`  ${REASON}  `);

    await press(button("Save correction"));

    expect(api.saves).toHaveLength(1);
    expect(api.saves[0]).toMatchObject({
      params: { jobId: JOB },
      body: { businessId: A, amountCents: 38000, reason: REASON },
    });
    expect(String(api.saves[0]?.idempotencyKey)).toMatch(/^[0-9a-f-]{36}$/);
    await emptyFormAgain();
  });

  it("Given a failed save, when Save is pressed again with the same amount and reason, then the same key is sent; a changed amount or a changed reason gets a new key", async () => {
    api.save = () => ({ ok: false, error: { code: "internal_error" } });
    await openForm();
    await typeAmount("380");
    await typeReason(REASON);

    await press(button("Save correction"));
    await press(button("Save correction"));
    await typeReason("Typo in the amount");
    await press(button("Save correction"));
    await typeAmount("390");
    await press(button("Save correction"));

    const keys = api.saves.map((one) => one.idempotencyKey);
    expect(keys).toHaveLength(4);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
    expect(keys[3]).not.toBe(keys[2]);
  });
});

// Spec: agent-os/specs/2026-12-19-0130-job-tech-share-change (B260, Web). Assumed markup: the
// Tech share row has a "Change" button; the stepper is the member drawer's, moved to features/ui
// ("Lower share" and "Raise share" around "<percent>%", hint "Whole percents, 0 to 100").
describe("job drawer tech share change", () => {
  /** The saved percent; a save that worked moves it, like the API. */
  let savedPercent = 35;
  /** The design's job: $420, $60 parts of the business; the split is parts first, then the percent. */
  const splitAt = (amount: number, percent: number) => {
    const cut = Math.trunc(((amount - 6000) * percent) / 100);
    return split(amount, cut, amount - cut, amount - 6000 - cut);
  };
  const percentPreview = (query: Record<string, unknown>): Answer => {
    const asked = query.amountCents !== undefined || query.techPercent !== undefined;
    const amount = query.amountCents === undefined ? 42000 : Number(query.amountCents);
    const percent = query.techPercent === undefined ? savedPercent : Number(query.techPercent);
    return {
      ok: true,
      value: {
        preview: {
          techPercent: savedPercent,
          partsCents: 6000,
          paidTo: "tech",
          now: splitAt(42000, savedPercent),
          after: asked ? splitAt(amount, percent) : null,
        },
      },
    };
  };
  const stepper = () =>
    button("Raise share")?.parentElement
      ? words(button("Raise share")?.parentElement as Element)
      : null;

  async function openChange() {
    await openForm();
    await press(button("Change"));
  }

  /** Presses a stepper button, then waits out the preview's debounce. */
  async function step(name: "Raise share" | "Lower share", times = 1) {
    for (let i = 0; i < times; i += 1) {
      const target = button(name);
      if (!target) throw new Error(`no ${name}`);
      act(() => target.click());
    }
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
  }

  beforeEach(() => {
    savedPercent = 35;
    api.preview = percentPreview;
    api.save = () => {
      const body = api.saves.at(-1)?.body as { techPercent?: number } | undefined;
      savedPercent = body?.techPercent ?? savedPercent;
      return { ok: true, value: {} };
    };
  });

  it('Given a done job and the owner with `job.change_amount_after_close`, when the drawer opens, then the Tech share row shows "<percent>%" and a "Change" link', async () => {
    await openForm();

    expect(shown()).toContain("Tech share35%");
    expect(button("Change")).toBeDefined();
  });

  // Starts next to each limit: every press draws the page again, and walking all the way took
  // over 5 s on a busy CI machine.
  it.each([
    { saved: 97, press: "Raise share", limit: "100%" },
    { saved: 3, press: "Lower share", limit: "0%" },
  ] as const)(
    'Given Change, when pressed, then the row shows the whole-percent stepper (− and +, "Whole percents, 0 to 100") starting at the saved percent; it never goes below 0 or above 100 ($press from $saved)',
    async ({ saved, press: name, limit }) => {
      savedPercent = saved;
      await openChange();
      const start = stepper();

      await step(name, 5);

      expect(start).toBe(`${saved}%`);
      expect(button("Lower share")).toBeDefined();
      expect(shown()).toContain("Whole percents, 0 to 100");
      expect(stepper()).toBe(limit);
    },
  );

  it('Given a changed percent, when the preview answers, then the lines read "<tech> gets <before> → <after>" and "Business keeps <before> → <after>"', async () => {
    await openChange();

    await step("Raise share", 5);

    // 36000 at 40% = 14400 to Dani; the business keeps 21600.
    expect(api.previews.at(-1)).toEqual({ jobId: JOB, businessId: A, techPercent: 40 });
    expect(shown()).toContain("Dani gets$126.00 → $144.00");
    expect(shown()).toContain("Business keeps$234.00 → $216.00");
  });

  it("Given a changed percent, a reason and an empty amount box, when the owner presses Save correction, then `correctJobAmount` is sent once with the saved amount, the `techPercent` and the reason", async () => {
    await openChange();
    await step("Raise share", 5);
    await typeReason(REASON);
    expect(amountBox()?.value).toBe("");

    await press(button("Save correction"));

    expect(api.saves).toHaveLength(1);
    expect(api.saves[0]).toMatchObject({
      params: { jobId: JOB },
      body: { businessId: A, amountCents: 42000, techPercent: 40, reason: REASON },
    });
  });

  it("Given the percent back at the saved value and no new amount, when the card shows, then Save correction is off", async () => {
    await openChange();
    await typeReason(REASON);
    await step("Raise share", 2);
    const changed = button("Save correction")?.hasAttribute("disabled");

    await step("Lower share", 2);

    expect(changed).toBe(false);
    expect(stepper()).toBe("35%");
    expect(button("Save correction")?.hasAttribute("disabled")).toBe(true);
  });

  it("Given a failed save, when Save is pressed again with the same amount, percent and reason, then the same `Idempotency-Key` is sent; a changed percent gets a new key", async () => {
    api.save = () => ({ ok: false, error: { code: "internal_error" } });
    await openChange();
    await step("Raise share", 5);
    await typeReason(REASON);

    await press(button("Save correction"));
    await press(button("Save correction"));
    await step("Raise share");
    await press(button("Save correction"));

    const keys = api.saves.map((one) => one.idempotencyKey);
    expect(keys).toHaveLength(3);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).not.toBe(keys[1]);
    expect(api.saves.map((one) => (one.body as { techPercent?: number }).techPercent)).toEqual([
      40, 40, 41,
    ]);
  });

  it("Given a save that worked, when the drawer reads again, then the stepper closes and the row shows the new percent", async () => {
    await openChange();
    await step("Raise share", 5);
    await typeReason(REASON);

    await press(button("Save correction"));

    expect(api.saves).toHaveLength(1);
    expect(button("Raise share")).toBeUndefined();
    expect(shown()).toMatch(/Tech share\s*40%/);
    await press(button("Correct the amount"));
    expect(shown()).toContain("Tech share40%");
    expect(button("Change")).toBeDefined();
  });
});

// Spec: agent-os/specs/2026-12-20-1926-web-amount-below-parts (B267, Web). Assumed markup: the
// popup is an alertdialog "Are you sure?" with buttons "Cancel" and "Save anyway".
describe("job drawer amount below the parts cost", () => {
  const PARTS = { ok: false, error: { code: "parts_above_amount_not_confirmed" } } as const;
  const JOB_B = "0193b6a0-7c00-7000-8000-0000000000c2";

  /** The save's answers in turn; the last one repeats. */
  const answers = (...list: unknown[]) => {
    api.save = () => (list.length > 1 ? list.shift() : list[0]);
  };
  const popup = () => document.querySelector('[role="alertdialog"]');
  /** The popup's own button (the drawer has a Cancel too). */
  const popupButton = (name: string) =>
    [...(popup()?.querySelectorAll("button") ?? [])].find((one) => words(one) === name);
  const flags = () =>
    api.saves.map(
      (one) => (one.body as { confirmPartsAboveAmount?: boolean }).confirmPartsAboveAmount,
    );

  async function saveBelowParts(amount = "50") {
    await openForm();
    await typeAmount(amount);
    await typeReason(REASON);
    await press(button("Save correction"));
  }

  it('Given a Save answered 409 `parts_above_amount_not_confirmed`, when shown, then an "Are you sure?" popup opens with "The parts cost more than the job." and "Parts <parts>, new amount <amount>.", Cancel and Save anyway, and no error line shows under the drawer', async () => {
    answers(PARTS);

    await saveBelowParts();

    expect(popup()).not.toBeNull();
    expect(words(popup() as Element)).toContain("Are you sure?");
    expect(words(popup() as Element)).toContain("The parts cost more than the job.");
    expect(words(popup() as Element)).toContain("Parts $60.00, new amount $50.00.");
    expect(popupButton("Cancel")).toBeDefined();
    expect(popupButton("Save anyway")).toBeDefined();
    expect(shown()).not.toContain("The correction didn't save. Try again.");
    expect(shown()).not.toContain("This job can't be corrected now.");
  });

  it("Given a Save answered 409 `parts_above_amount_not_confirmed` while the preview has no parts (loading or failed), when shown, then the popup still opens, without the numbers line, and Save anyway works (Save never does nothing)", async () => {
    answers(PARTS, { ok: true, value: {} });
    // The typed amount's preview fails after the save is refused, so no parts are known.
    let failPreview: (answer: Answer) => void = () => undefined;
    api.preview = (query) =>
      query.amountCents === undefined
        ? previewAnswer(query)
        : new Promise((resolve) => {
            failPreview = resolve;
          });
    await saveBelowParts();
    failPreview({ ok: false, error: { code: "internal_error" } });
    await settle();

    expect(popup()).not.toBeNull();
    expect(words(popup() as Element)).toContain("The parts cost more than the job.");
    expect(words(popup() as Element)).not.toContain("Parts $");
    await press(popupButton("Save anyway"));
    expect(api.saves).toHaveLength(2);
    expect(flags()).toEqual([undefined, true]);
    expect(popup()).toBeNull();
  });

  it("Given the popup, when the owner presses Save anyway, then `correctJobAmount` is sent once more with the same amount, percent, reason, the same `Idempotency-Key` and `confirmPartsAboveAmount: true`", async () => {
    answers(PARTS, { ok: true, value: {} });
    await saveBelowParts();

    await press(popupButton("Save anyway"));

    expect(api.saves).toHaveLength(2);
    expect(api.saves[1]?.idempotencyKey).toBe(api.saves[0]?.idempotencyKey);
    expect(api.saves[1]).toMatchObject({
      params: { jobId: JOB },
      body: { businessId: A, amountCents: 5000, reason: REASON, confirmPartsAboveAmount: true },
    });
    expect((api.saves[1]?.body as { techPercent?: number } | undefined)?.techPercent).toBe(
      (api.saves[0]?.body as { techPercent?: number } | undefined)?.techPercent,
    );
  });

  it("Given Save anyway succeeded, when shown, then the popup closes, the amount and reason clear and every jobs query reads again (as B240)", async () => {
    answers(PARTS, { ok: true, value: {} });
    await saveBelowParts();
    const opened = popup() !== null;
    const searches = api.searches;
    const details = api.details;

    await press(popupButton("Save anyway"));

    expect(opened).toBe(true);
    expect(popup()).toBeNull();
    await emptyFormAgain();
    expect(api.searches).toBeGreaterThan(searches);
    expect(api.details).toBeGreaterThan(details);
  });

  it("Given the popup, when the owner presses Cancel or Escape, then it closes, nothing more is sent, and the typed amount and reason stay", async () => {
    answers(PARTS);
    await saveBelowParts();
    const openedFirst = popup() !== null;

    await press(popupButton("Cancel"));
    const afterCancel = popup();
    await press(button("Save correction"));
    const openedAgain = popup() !== null;
    act(() => {
      popup()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await settle();

    expect(openedFirst).toBe(true);
    expect(afterCancel).toBeNull();
    expect(openedAgain).toBe(true);
    expect(popup()).toBeNull();
    expect(button("Save correction")).toBeDefined();
    expect(api.saves).toHaveLength(2);
    expect(flags()).not.toContain(true);
    expect(amountBox()?.value).toBe("50");
    expect((reasonBox() as HTMLInputElement | null)?.value).toBe(REASON);
  });

  it("Given a confirmed save that failed (not a 409 for parts), when the owner presses Save again with the same amount, percent and reason, then it sends the same key with `confirmPartsAboveAmount: true` (no second popup); a changed amount, percent or reason gets a new key and no flag", async () => {
    answers(PARTS, { ok: false, error: { code: "internal_error" } });
    await saveBelowParts();
    await press(popupButton("Save anyway"));

    await press(button("Save correction"));
    const secondPopup = popup();
    await typeAmount("40");
    await press(button("Save correction"));

    const keys = api.saves.map((one) => one.idempotencyKey);
    expect(keys).toHaveLength(4);
    expect(keys[1]).toBe(keys[0]);
    expect(keys[2]).toBe(keys[0]);
    expect(keys[3]).not.toBe(keys[0]);
    expect(secondPopup).toBeNull();
    expect(flags()).toEqual([undefined, true, true, undefined]);
  });

  it("Given a correction at or above the parts cost, when saved, then no popup shows and the body has no `confirmPartsAboveAmount: true` (as B240)", async () => {
    await saveBelowParts("380");

    expect(api.saves).toHaveLength(1);
    expect(popup()).toBeNull();
    expect(flags()).not.toContain(true);
  });

  it("Given Save anyway is sending, when shown, then Save anyway is off (one send at a time)", async () => {
    answers(PARTS, new Promise(() => undefined));
    await saveBelowParts();

    await press(popupButton("Save anyway"));

    expect(popupButton("Save anyway")?.hasAttribute("disabled")).toBe(true);
    await press(popupButton("Save anyway")).catch(() => undefined);
    expect(api.saves).toHaveLength(2);
  });

  it("Given Save anyway answered 409 `illegal_status_change` or 404, when shown, then the popup closes and the drawer says the job can't be corrected now (as B240)", async () => {
    for (const code of ["illegal_status_change", "not_found"]) {
      answers(PARTS, { ok: false, error: { code } });
      await saveBelowParts();
      const opened = popup() !== null;

      await press(popupButton("Save anyway"));

      expect(opened).toBe(true);
      expect(popup()).toBeNull();
      expect(shown()).toContain("This job can't be corrected now.");
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("Given another job's drawer opens while the popup is open, when shown, then the popup is gone", async () => {
    api.more = [doneJob({ id: JOB_B, number: 1044, customerName: "Ann Lee" })];
    answers(PARTS);
    await saveBelowParts();
    const opened = popup() !== null;

    await press(rows()[1]);

    expect(opened).toBe(true);
    expect(popup()).toBeNull();
    expect(shown()).not.toContain("The parts cost more than the job.");
  });

  it("Given a refused save, when the popup's numbers are made, then parts come from the preview's `partsCents` and the amount from the cents that were sent", async () => {
    api.preview = (query) => {
      const answer = previewAnswer(query) as { ok: true; value: { preview: object } };
      return { ok: true, value: { preview: { ...answer.value.preview, partsCents: 7500 } } };
    };
    answers(PARTS);

    await saveBelowParts("$50.00");

    expect(words(popup() as Element)).toContain("Parts $75.00, new amount $50.00.");
  });

  it('Given a new amount of $0.00 below the parts, when the popup shows, then it reads "new amount $0.00"', async () => {
    answers(PARTS);

    await saveBelowParts("0");

    expect(api.saves[0]?.body).toMatchObject({ amountCents: 0 });
    expect(words(popup() as Element)).toContain("new amount $0.00");
  });

  it("Given an owner without `job.change_amount_after_close`, or a job not done, when the drawer opens, then there is no correction and so no popup (as B240; the API checks again)", async () => {
    answers(PARTS);
    auth.businesses = { [A]: ["job.view_all"] };
    await openJob();
    const noAction = { save: button("Save correction"), popup: popup() };
    act(() => root.unmount());
    root = createRoot(host);

    auth.businesses = { [A]: ["job.view_all", "job.change_amount_after_close"] };
    api.job = doneJob({
      status: "arrived",
      closedAt: null,
      amountCents: null,
      paymentMethod: null,
    });
    await openJob();

    expect(noAction).toEqual({ save: undefined, popup: null });
    expect(button("Save correction")).toBeUndefined();
    expect(popup()).toBeNull();
    expect(button("Save anyway")).toBeUndefined();
    expect(api.saves).toHaveLength(0);
  });
});
