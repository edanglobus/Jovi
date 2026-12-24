// Spec: agent-os/specs/2026-12-20-2011-web-tech-share-row (B296, Web). The jobs page with its
// hooks in happy-dom: an open job's Money card with the Tech share row and its change card.
// No network: getApi is a fake; the signed in person is a fake. Assumed markup: Change is a
// button or link; the choices are radio inputs inside labels (as the member drawer); the stepper
// is the features/ui PercentStepper; the footer is the drawer's footer element.
// Spec: agent-os/specs/2026-12-20-2130-web-price-range-row (B310): a Price range row shows
// the job type's range when the job has no quote. B374 gave the quote its own label and cents.
import type { JobListItem } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../../test/jobs-table.fake";
import { JobsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const JOB_B = "0193b6a0-7c00-7000-8000-0000000000c2";

type Answer = { ok: true; value: unknown } | { ok: false; error: { code: string } };
type Input = Record<string, Record<string, unknown>>;

const api = vi.hoisted(() => ({
  routes: [] as string[],
  searches: 0,
  details: 0,
  previews: [] as Record<string, unknown>[],
  /** The preview's answer for a job; null keeps it loading. */
  preview: null as null | ((jobId: string) => unknown),
  saves: [] as { params: unknown; body: unknown }[],
  /** The save's answer; a promise that never settles keeps it sending. */
  save: (): unknown => undefined,
  job: null as unknown,
  more: [] as unknown[],
  /** The saved job percent and what it follows without one, as the API holds them. */
  jobPercent: null as number | null,
  followPercent: 35,
  quotedPriceCents: 18000 as number | null,
  /** The job type's range in the detail (B310). */
  priceMinCents: null as number | null,
  priceMaxCents: null as number | null,
}));

function detailCall(input: Input) {
  api.details += 1;
  const listed = [api.job, ...api.more] as { id: string; status: string }[];
  const job = listed.find((one) => one.id === input.params?.jobId) ?? listed[0];
  return {
    ok: true,
    value: {
      job: {
        id: job?.id,
        number: 1043,
        businessId: A,
        status: job?.status,
        urgent: false,
        scheduledAt: "2026-12-16T16:00:00.000Z",
        createdAt: "2026-12-12T15:00:00.000Z",
        leadSource: null,
        jobType: {
          name: "Car lockout",
          icon: "wrench",
          priceMinCents: api.priceMinCents,
          priceMaxCents: api.priceMaxCents,
        },
        techId: DANI,
        techName: "Dani",
        quotedPriceCents: api.quotedPriceCents,
        jobPercent: api.jobPercent,
        customer: null,
        timeline: [],
        customFieldList: [],
        openOffers: [],
        declinedTechIds: [],
        givenBack: null,
        durationMinutes: 60,
      },
    },
  };
}
function previewCall(input: Input) {
  api.previews.push({ ...input.params, ...input.query });
  const jobId = String(input.params?.jobId);
  return api.preview ? api.preview(jobId) : new Promise(() => undefined);
}
function searchCall(id: string | undefined) {
  if (id !== "searchJobsTable") return { ok: false, error: { code: "not_found" } };
  api.searches += 1;
  return { ok: true, value: tablePage([api.job, ...api.more] as JobListItem[]) };
}
function saveCall(input: Input) {
  api.saves.push({ params: input.params, body: input.body });
  return api.save();
}
/** The B240 correction preview of a done job: $420, $60 parts, 35%. */
function correctionCall() {
  const now = {
    amountCents: 42000,
    techShareCents: 12600,
    businessShareCents: 29400,
    businessKeepsCents: 23400,
  };
  return {
    ok: true,
    value: { preview: { techPercent: 35, partsCents: 6000, paidTo: "tech", now, after: null } },
  };
}
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Input) => {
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
      if (route.id === "getJobDetail") return detailCall(input);
      if (route.id === "previewJobPercent") return previewCall(input);
      if (route.id === "setJobPercent") return saveCall(input);
      if (route.id === "previewJobCorrection") return correctionCall();
      return searchCall(route.id);
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses, useUserId: () => null }));

const openJobItem = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: JOB,
  businessId: A,
  number: 1043,
  status: "accepted",
  urgent: false,
  jobType: { name: "Car lockout", icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000f1",
  customerName: "John Reed",
  address: "1 Main St",
  techId: DANI,
  techName: "Dani",
  start: "2026-12-16T16:00:00.000Z",
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  ...parts,
});

/** The API's preview: the saved job percent, else what it follows. */
const previewAnswer = (jobId: string): Answer => {
  const percent = api.jobPercent ?? api.followPercent;
  const net = api.quotedPriceCents;
  const cut = net === null ? 0 : Math.trunc((net * percent) / 100);
  return {
    ok: true,
    value: {
      preview: {
        jobId,
        jobPercent: api.jobPercent,
        followPercent: api.followPercent,
        techName: "Dani",
        percent,
        quotedPriceCents: net,
        partsCents: 0,
        split:
          net === null ? null : { netCents: net, techCutCents: cut, businessKeepsCents: net - cut },
      },
    },
  };
};

let host: HTMLElement;
let root: Root;
let client: QueryClient;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open() {
  vi.setSystemTime(new Date("2026-12-15T18:00:00Z"));
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <JobsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => document.body.textContent?.replace(/\s+/g, " ") ?? "";
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const button = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button, a")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const off = (name: string) => button(name)?.hasAttribute("disabled");
const footerButtons = () =>
  [...(drawer()?.querySelectorAll("footer button") ?? [])].map((one) => words(one));
const stepper = () => {
  const raise = button("Raise share");
  return raise?.parentElement ? words(raise.parentElement) : null;
};
/** The job rows, without the bands. */
const rows = () =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].filter(
    (one) => !one.querySelector("th"),
  );

/** The radio whose label starts with `label` inside the drawer. */
function choice(label: string): HTMLInputElement {
  const found = [...(drawer()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith(label),
  );
  const input =
    found?.querySelector("input") ??
    (found?.htmlFor ? document.getElementById(found.htmlFor) : null);
  if (!(input instanceof HTMLInputElement)) throw new Error(`no choice ${label}`);
  return input;
}

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function step(name: "Raise share" | "Lower share", times = 1) {
  for (let i = 0; i < times; i += 1) {
    const target = button(name);
    if (!target) throw new Error(`no ${name}`);
    act(() => target.click());
  }
  await settle();
}

async function openJob() {
  await open();
  await press(rows()[0]);
}

async function openChange() {
  await openJob();
  await press(button("Change"));
}

/** Every jobs query reads again, as after any change on the page. */
async function readJobsAgain() {
  await act(async () => {
    await client.invalidateQueries({ queryKey: ["jobs"] });
  });
  await settle();
}

const SHARE_CARD = "Tech share for this job";
const MONEY_SUB = "Set when the job is closed";

beforeEach(() => {
  vi.useFakeTimers();
  api.routes.length = 0;
  api.searches = 0;
  api.details = 0;
  api.previews.length = 0;
  api.preview = previewAnswer;
  api.saves.length = 0;
  api.jobPercent = null;
  api.followPercent = 35;
  api.quotedPriceCents = 18000;
  api.priceMinCents = null;
  api.priceMaxCents = null;
  api.save = () => {
    const body = api.saves.at(-1)?.body as { jobPercent: number | null };
    api.jobPercent = body.jobPercent;
    return { ok: true, value: { percent: { businessId: A, jobId: JOB, ...body } } };
  };
  api.job = openJobItem();
  api.more = [];
  auth.businesses = { [A]: ["job.view_all", "team.manage"] };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("tech share row", () => {
  it('Given an open job and an owner with `team.manage`, when the drawer opens, then it shows a Money card "Set when the job is closed" with a Tech share row and a "Change" link', async () => {
    await openJob();

    expect(shown()).toContain("Money");
    expect(shown()).toContain(MONEY_SUB);
    expect(shown()).toContain("Tech share");
    expect(button("Change")).toBeDefined();
  });

  it("Given a job at 40%, when the preview answers, then the Tech share row reads `40%` with no source label", async () => {
    api.jobPercent = 40;

    await openJob();

    expect(api.routes).toContain("previewJobPercent");
    expect(shown()).toMatch(/Tech share\s*40%\s*Change/);
  });

  it("Given a job with no percent and a follow percent of 35, when the preview answers, then the row reads `35%` with no source label", async () => {
    await openJob();

    expect(api.routes).toContain("previewJobPercent");
    expect(shown()).toMatch(/Tech share\s*35%\s*Change/);
  });

  it("Given a job quoted $180, when the Money card shows, then the Quote row reads `$180.00`; with no quoted price there is no price row", async () => {
    await openJob();
    const quoted = shown();
    act(() => root.unmount());
    root = createRoot(host);
    api.quotedPriceCents = null;

    await openJob();

    expect(quoted).toContain(MONEY_SUB);
    expect(quoted).toMatch(/Quote\s*\$180\.00/);
    expect(shown()).toContain(MONEY_SUB);
    expect(shown()).not.toMatch(/Price|Quote/);
  });

  it("Given the preview is loading, when the card shows, then the row has no number and no Change", async () => {
    api.preview = null;

    await openJob();

    expect(shown()).toContain(MONEY_SUB);
    expect(shown()).toContain("Tech share");
    expect(shown()).not.toMatch(/Tech share\s*\d+%/);
    expect(button("Change")).toBeUndefined();
  });

  it("Given the preview failed, when the card shows, then it says the tech share couldn't load and Try again asks it again", async () => {
    let fail = true;
    api.preview = (jobId) =>
      fail ? { ok: false, error: { code: "internal_error" } } : previewAnswer(jobId);
    await openJob();
    const failed = shown();
    const asked = api.previews.length;
    fail = false;

    await press(button("Try again"));

    expect(failed).toMatch(/tech share couldn.t load/i);
    expect(api.previews.length).toBeGreaterThan(asked);
    expect(shown()).toMatch(/Tech share\s*35%/);
  });

  it("Given a person with `job.view_all` but not `team.manage`, when the drawer of an open job opens, then there is no Money card and no preview is asked", async () => {
    auth.businesses = { [A]: ["job.view_all"] };

    await openJob();

    expect(drawer()).not.toBeNull();
    expect(shown()).not.toContain(MONEY_SUB);
    expect(api.routes).not.toContain("previewJobPercent");
    expect(api.routes).toContain("getJobDetail");
  });

  it("Given a done job, when the drawer opens, then it shows the saved split (B374: what Dani keeps) and no preview is asked; a canceled job has no Money card", async () => {
    auth.businesses = { [A]: ["job.view_all", "team.manage", "job.change_amount_after_close"] };
    api.job = openJobItem({
      status: "done",
      closedAt: "2026-12-12T18:30:00.000Z",
      amountCents: 42000,
      paymentMethod: "cash",
    });
    await openJob();
    const done = shown();
    const doneRoutes = [...api.routes];
    act(() => root.unmount());
    root = createRoot(host);
    api.routes.length = 0;
    api.job = openJobItem({ status: "canceled" });

    await openJob();

    expect(done).toMatch(/\$420\.00.*Dani keeps\s*\$126\.00/);
    expect(done).not.toContain(MONEY_SUB);
    expect(doneRoutes).not.toContain("previewJobPercent");
    expect(drawer()).not.toBeNull();
    expect(shown()).not.toContain(MONEY_SUB);
    expect(shown()).not.toContain("Dani keeps");
    expect(api.routes).not.toContain("previewJobPercent");
  });

  it('Given every `["jobs"]` query reads again, when the drawer is open, then the preview is asked again', async () => {
    await openJob();
    const asked = api.previews.length;

    await readJobsAgain();

    expect(asked).toBeGreaterThan(0);
    expect(api.previews.length).toBeGreaterThan(asked);
  });
});

describe("tech share change", () => {
  it('Given the row, when the owner presses Change, then the card "Tech share for this job" shows with "Changes this job only. Closed jobs keep the split they closed with." and the footer reads Cancel and Save share', async () => {
    await openJob();

    await press(button("Change"));

    expect(shown()).toContain(SHARE_CARD);
    expect(shown()).toContain(
      "Changes this job only. Closed jobs keep the split they closed with.",
    );
    expect(footerButtons()).toEqual(["Cancel", "Save share"]);
  });

  it("Given a job with no percent and a follow percent of 35, when Change opens, then Business default is picked and reads `35%`", async () => {
    await openChange();

    expect(choice("Business default").checked).toBe(true);
    expect(words(choice("Business default").closest("label"))).toContain("35%");
    expect(choice("Custom for this job").checked).toBe(false);
  });

  it("Given a job at 40%, when Change opens, then Custom for this job is picked at 40%", async () => {
    api.jobPercent = 40;

    await openChange();

    expect(choice("Custom for this job").checked).toBe(true);
    expect(stepper()).toBe("40%");
  });

  it("Given Business default picked and a follow percent of 35, when the owner picks Custom for this job, then the stepper starts at 35", async () => {
    await openChange();

    await press(choice("Custom for this job"));

    expect(choice("Custom for this job").checked).toBe(true);
    expect(stepper()).toBe("35%");
  });

  it("Given Custom at 40%, when the owner presses + or −, then it moves by one", async () => {
    api.jobPercent = 40;
    await openChange();

    await step("Raise share");
    const up = stepper();
    await step("Lower share");

    expect([up, stepper()]).toEqual(["41%", "40%"]);
  });

  // Starts next to each limit: every press draws the page again, and walking there from 40% took
  // over 3 s on a busy CI machine.
  it.each([
    { saved: 97, press: "Raise share", limit: "100%" },
    { saved: 3, press: "Lower share", limit: "0%" },
  ] as const)(
    "Given Custom at $saved%, when the owner presses $press five times, then it stops at $limit",
    async ({ saved, press: name, limit }) => {
      api.jobPercent = saved;
      await openChange();

      await step(name, 5);

      expect(stepper()).toBe(limit);
    },
  );

  it("Given Business default picked, when the card shows, then the stepper does nothing", async () => {
    await openChange();
    const raise = button("Raise share");

    if (raise) await press(raise);

    expect(shown()).toContain(SHARE_CARD);
    expect(choice("Business default").checked).toBe(true);
    expect(raise === undefined || raise.hasAttribute("disabled")).toBe(true);
    expect(off("Save share")).toBe(true);
  });

  it("Given the pick equals the saved value, when the card shows, then Save share is off", async () => {
    api.jobPercent = 40;
    await openChange();
    const saved = off("Save share");
    await step("Raise share");
    const changed = off("Save share");

    await step("Lower share");

    expect(saved).toBe(true);
    expect(changed).toBe(false);
    expect(off("Save share")).toBe(true);
  });

  it("Given Custom at 40%, when the owner presses Save share, then `setJobPercent` is sent once with the job's `businessId` and `jobPercent` 40", async () => {
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);

    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
    expect(api.saves[0]).toEqual({
      params: { jobId: JOB },
      body: { businessId: A, jobPercent: 40 },
    });
  });

  it("Given a job at 40%, when the owner picks Business default and saves, then `setJobPercent` is sent with `jobPercent` null", async () => {
    api.jobPercent = 40;
    await openChange();
    await press(choice("Business default"));

    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
    expect(api.saves[0]?.body).toEqual({ businessId: A, jobPercent: null });
  });

  it('Given a save that worked, when it answers, then the change card closes, every `["jobs"]` query reads again and the row shows the new percent', async () => {
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);
    const searches = api.searches;
    const details = api.details;
    const previews = api.previews.length;

    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
    expect(shown()).not.toContain(SHARE_CARD);
    expect(api.searches).toBeGreaterThan(searches);
    expect(api.details).toBeGreaterThan(details);
    expect(api.previews.length).toBeGreaterThan(previews);
    expect(shown()).toMatch(/Tech share\s*40%\s*Change/);
  });

  it("Given Save share sending, when the owner presses it again, then nothing more is sent", async () => {
    api.save = () => new Promise(() => undefined);
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);

    await press(button("Save share"));
    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
  });

  it('Given the job closed meanwhile, when Save share answers 409 `illegal_status_change`, then the change card closes, it says the job is closed and keeps its split, and every `["jobs"]` query reads again', async () => {
    api.save = () => ({ ok: false, error: { code: "illegal_status_change" } });
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);
    const searches = api.searches;

    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
    expect(shown()).not.toContain(SHARE_CARD);
    expect(shown()).toMatch(/job (is )?closed/i);
    expect(shown()).toMatch(/keeps (its|the) split/i);
    expect(api.searches).toBeGreaterThan(searches);
  });

  it('Given the job is gone, when Save share answers 404 `not_found`, then it says the job is no longer available and every `["jobs"]` query reads again', async () => {
    api.save = () => ({ ok: false, error: { code: "not_found" } });
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);
    const searches = api.searches;

    await press(button("Save share"));

    expect(api.saves).toHaveLength(1);
    expect(shown()).toContain("This job is no longer available");
    expect(api.searches).toBeGreaterThan(searches);
  });

  it("Given no connection or another failure, when Save share answers, then the pick stays, a short reason shows and Save share can be pressed again", async () => {
    for (const code of ["service_unavailable", "internal_error"]) {
      api.saves.length = 0;
      api.save = () => ({ ok: false, error: { code } });
      await openChange();
      await press(choice("Custom for this job"));
      await step("Raise share", 5);

      await press(button("Save share"));
      const reason = words(drawer()?.querySelector('[role="alert"]'));
      const kept = [choice("Custom for this job").checked, stepper(), off("Save share")];
      await press(button("Save share"));

      expect(reason.length).toBeGreaterThan(0);
      expect(kept).toEqual([true, "40%", false]);
      expect(api.saves).toHaveLength(2);
      act(() => root.unmount());
      root = createRoot(host);
    }
  });

  it("Given a pick, when the owner presses Cancel, X or opens another row, then the change card closes and the next Change starts from the saved value", async () => {
    api.jobPercent = 40;
    api.more = [openJobItem({ id: JOB_B, number: 1044, customerName: "Ann Lee" })];
    await openChange();
    await step("Raise share");
    await press(button("Cancel"));
    const afterCancel = [shown().includes(SHARE_CARD), drawer() !== null];
    await press(button("Change"));
    const fromCancel = stepper();
    await step("Raise share");
    await press(button("Close"));
    const afterX = drawer();
    await press(rows()[0]);
    await press(button("Change"));
    const fromX = stepper();
    await step("Raise share");

    await press(rows()[1]);
    const otherRow = shown().includes(SHARE_CARD);
    await press(rows()[0]);
    await press(button("Change"));

    expect(afterCancel).toEqual([false, true]);
    expect(fromCancel).toBe("40%");
    expect(afterX).toBeNull();
    expect(fromX).toBe("40%");
    expect(otherRow).toBe(false);
    expect(stepper()).toBe("40%");
    expect(api.saves).toHaveLength(0);
  });
});

describe("tech share permissions", () => {
  it("Given the owner of business A, when they open a job of business A, then the preview and the save send business A's id and the job's id only", async () => {
    auth.businesses = {
      [A]: ["job.view_all", "team.manage"],
      [B]: ["job.view_all", "team.manage"],
    };
    await openChange();
    await press(choice("Custom for this job"));
    await step("Raise share", 5);

    await press(button("Save share"));

    expect(api.previews.length).toBeGreaterThan(0);
    for (const asked of api.previews) expect(asked).toEqual({ jobId: JOB, businessId: A });
    expect(api.saves).toEqual([
      { params: { jobId: JOB }, body: { businessId: A, jobPercent: 40 } },
    ]);
  });

  it("Given a page business without `team.manage`, when an open job's drawer shows, then no Change and no `setJobPercent` can be sent", async () => {
    auth.businesses = { [A]: ["job.view_all", "job.assign", "job.cancel"] };

    await openJob();

    expect(drawer()).not.toBeNull();
    expect(button("Change")).toBeUndefined();
    expect(button("Save share")).toBeUndefined();
    expect(api.routes).not.toContain("previewJobPercent");
    expect(api.routes).not.toContain("setJobPercent");
  });

  it("Given the preview answers 403 `permission_denied` or 404 `not_found`, when the card shows, then it shows the couldn't-load line and no Change", async () => {
    for (const code of ["permission_denied", "not_found"]) {
      api.preview = () => ({ ok: false, error: { code } });

      await openJob();

      expect(shown()).toContain(MONEY_SUB);
      expect(shown()).toMatch(/tech share couldn.t load/i);
      expect(button("Change")).toBeUndefined();
      act(() => root.unmount());
      root = createRoot(host);
    }
  });
});

describe("price range row (B310)", () => {
  const range = (min: number | null, max: number | null) => {
    api.priceMinCents = min;
    api.priceMaxCents = max;
  };
  /** The words of the Quote or Price range row, up to the next row. */
  const priceRow = () =>
    shown().match(/(?:Quote|Price range)\s*(\$[\d.,]+(?: to \$[\d.,]+)?)/)?.[1] ?? null;

  it("Given an open job quoted $180 whose job type is $180 to $420, when the Money card shows, then the Quote row reads `$180.00`", async () => {
    range(18000, 42000);

    await openJob();

    expect(shown()).toContain(MONEY_SUB);
    expect(priceRow()).toBe("$180.00");
  });

  it("Given an open job with no quote whose job type is $180 to $420, when the Money card shows, then the Price range row reads `$180 to $420`", async () => {
    api.quotedPriceCents = null;
    range(18000, 42000);

    await openJob();

    expect(shown()).toContain(MONEY_SUB);
    expect(priceRow()).toBe("$180 to $420");
  });

  it("Given a range with cents (min 9550, max 18500), when the row shows, then it reads `$95.50 to $185`", async () => {
    api.quotedPriceCents = null;
    range(9550, 18500);

    await openJob();

    expect(priceRow()).toBe("$95.50 to $185");
  });

  it("Given an open job with no quote whose job type has no range or only one end, when the Money card shows, then there is no price row", async () => {
    api.quotedPriceCents = null;
    const views: string[] = [];
    for (const [min, max] of [
      [null, null],
      [18000, null],
      [null, 42000],
    ] as const) {
      range(min, max);
      act(() => root.unmount());
      root = createRoot(host);

      await openJob();

      views.push(shown());
    }

    for (const view of views) {
      expect(view).toContain(MONEY_SUB);
      expect(view).not.toMatch(/Price|Quote/);
    }
  });

  it("Given a page business without `team.manage`, when an open job's drawer shows, then there is no Money card and no price row (B296, unchanged)", async () => {
    auth.businesses = { [A]: ["job.view_all"] };
    api.quotedPriceCents = null;
    range(18000, 42000);

    await openJob();

    expect(api.routes).toContain("getJobDetail");
    expect(shown()).not.toContain(MONEY_SUB);
    expect(shown()).not.toMatch(/Price|Quote/);
    expect(shown()).not.toContain("$180 to $420");
  });
});
