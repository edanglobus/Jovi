// Spec: agent-os/specs/2026-12-20-2250-owner-job-edit (B273), "Web Edit job drawer" and
// "Permissions". Design: jobs-edit-job-drawer.png (222:11608). The jobs page with its hooks in
// happy-dom; getApi is a fake that answers by route id, the signed-in person is a fake.
// Dates: Sunday 2026-12-20 in America/Chicago (CST, UTC-6); the job is at 4:30 PM.
// Assumed markup: the drawer is the shared Drawer (role="dialog"); its footer has `<button>`s
// "Edit job", "Cancel", "Save changes"; each edit field's wrapper carries `data-field`
// (jobTypeId, date, startTime, durationMinutes); Job type, Date and Start time are `<select>`s
// (name jobTypeId, date, startTime) whose picked option reads "AC service call", "Today, Dec 20",
// "4:30 PM"; Length chips are `<button aria-pressed>` inside [data-field="durationMinutes"];
// a field's problem is `[data-error="<path>"]` inside that field's wrapper. The Tech busy dialog
// is the shared Dialog over it (role="alertdialog", B549) with "Change time" and "Save anyway".
import type { JobDetail, JobListItem, JobType } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { tablePage } from "../../../test/jobs-table.fake";
import { JobsPage } from ".";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const JOB = "0193b6a0-7c00-7000-8000-0000000000c1";
const BUSY_JOB = "0193b6a0-7c00-7000-8000-0000000000c9";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
const CUSTOMER = "0193b6a0-7c00-7000-8000-0000000000d1";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const LOCKOUT = "0193b6a0-7c00-7000-8000-0000000000e2";
// Noon, 4:30 PM and 5:00 PM in Chicago on 2026-12-20.
const NOON = "2026-12-20T18:00:00.000Z";
const HALF_PAST_FOUR = "2026-12-20T22:30:00.000Z";
const FIVE_PM = "2026-12-20T23:00:00.000Z";
// A job number written out reads as a 4-digit hex color to the token guard (css-variables.test.ts).
const jobNumber = (n: number) => `#${n}`;
const NO = jobNumber(1047);

type Call = (input: Record<string, Record<string, unknown>>) => unknown;

const api = vi.hoisted(() => ({
  /** Answers by route id; what was sent is kept for every route. */
  answers: {} as Record<string, Call>,
  sent: [] as { id: string; params: unknown; query: unknown; body: unknown }[],
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id?: string }, input: Record<string, Record<string, unknown>>) => {
      const id = route.id ?? "";
      api.sent.push({ id, params: input.params, query: input.query, body: input.body });
      const answer = api.answers[id];
      return answer ? answer(input) : { ok: false, error: { code: "not_found" } };
    },
  }),
}));
const auth = vi.hoisted(() => ({
  businesses: {} as Record<string, string[]>,
  userId: null as string | null,
}));
vi.mock("../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => auth.userId,
}));

const jobType = (id: string, name: string, durationMinutes: number): JobType => ({
  id,
  key: name.toLowerCase().replace(/ /g, "_"),
  name,
  icon: "key",
  durationMinutes,
  priceMinCents: null,
  priceMaxCents: null,
  fields: [],
});

const OTHER = "0193b6a0-7c00-7000-8000-0000000000e9";
const other: JobType = {
  ...jobType(OTHER, "Other", 60),
  fields: [{ key: "what", label: "What is the job?", type: "text", required: true }],
};

const row = (parts: Partial<JobListItem> = {}): JobListItem => ({
  id: JOB,
  businessId: A,
  number: 1047,
  status: "accepted",
  urgent: false,
  jobType: { name: "AC service call", icon: "fan" },
  customerId: CUSTOMER,
  customerName: "Maria Lopez",
  address: "412 Elm St",
  techId: DANI,
  techName: "Dani",
  start: HALF_PAST_FOUR,
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
  ...parts,
});

const detail = (parts: Partial<JobDetail> = {}): JobDetail => ({
  id: JOB,
  number: 1047,
  businessId: A,
  status: "accepted",
  urgent: false,
  scheduledAt: HALF_PAST_FOUR,
  createdAt: "2026-12-20T14:00:00.000Z",
  leadSource: null,
  jobTypeId: AC,
  durationMinutes: 90,
  jobType: {
    name: "AC service call",
    icon: "fan",
    priceMinCents: null,
    priceMaxCents: null,
    durationMinutes: 90,
  },
  techId: DANI,
  techName: "Dani",
  quotedPriceCents: null,
  jobPercent: null,
  customer: {
    id: CUSTOMER,
    name: "Maria Lopez",
    phone: "+12145550142",
    address: "412 Elm St",
    notes: null,
  },
  timeline: [{ fromStatus: null, toStatus: "new", byName: "Avi", at: "2026-12-20T14:00:00.000Z" }],
  openOffers: [],
  declinedTechIds: [],
  customFieldList: [],
  givenBack: null,
  ...parts,
});

const ok = (value: unknown) => ({ ok: true, value });
const failed = (status: number, code: string, details?: { path: string; message: string }[]) => ({
  ok: false,
  status,
  error: { code, message: "Refused", details },
});
const techBusy = failed(409, "tech_busy", [{ path: "busyJobIds", message: BUSY_JOB }]);

/** The page's reads: one row, its detail, Chicago, AC service call and Lockout. */
function answersFor(rowNow: JobListItem, detailNow: JobDetail) {
  let shownRow = rowNow;
  let shownDetail = detailNow;
  api.answers = {
    searchJobsTable: () => ok(tablePage([shownRow])),
    getJobDetail: () => ok({ job: shownDetail }),
    getCalendar: (input) =>
      ok({
        timeZone: "America/Chicago",
        from: input.query?.from,
        days: 1,
        techs: [{ id: DANI, name: "Dani" }],
        jobs: [],
      }),
    listJobTypes: () =>
      ok({
        jobTypes: [jobType(AC, "AC service call", 90), jobType(LOCKOUT, "Lockout", 30), other],
      }),
  };
  return {
    /** What the reads answer after a save. */
    moveTo(scheduledAt: string) {
      shownRow = { ...shownRow, start: scheduledAt };
      shownDetail = { ...shownDetail, scheduledAt };
    },
  };
}

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

const words = (one: Element | null | undefined) =>
  one?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const named = (scope: ParentNode, name: string) =>
  [...scope.querySelectorAll("button")].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const dialogs = () => [...document.querySelectorAll<HTMLElement>('[role="dialog"]')];
const drawer = () => dialogs()[0];
const drawerText = () => words(drawer());
const inDrawer = (name: string) => {
  const panel = drawer();
  return panel ? named(panel, name) : undefined;
};
/** The check over the panel, by its title: the panel's push line says "is busy then" too. */
const busyDialog = () =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"], [role="alertdialog"]')].find((one) =>
    words(one.querySelector("h2")).includes("is busy then"),
  );
const field = (name: string) => drawer()?.querySelector<HTMLElement>(`[data-field="${name}"]`);
const select = (name: string) =>
  drawer()?.querySelector<HTMLSelectElement>(`select[name="${name}"]`);
const picked = (name: string) => {
  const one = select(name);
  return one ? words(one.options[one.selectedIndex]) : undefined;
};
const chips = () => [...(field("durationMinutes")?.querySelectorAll("button") ?? [])];
const pickedChips = () =>
  chips()
    .filter((one) => one.getAttribute("aria-pressed") === "true")
    .map((one) => words(one));
const rowOf = (text: string) =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].find((one) =>
    words(one).includes(text),
  );
const edits = () => api.sent.filter((one) => one.id === "editJob");

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function choose(name: string, optionText: string) {
  const one = select(name);
  const option = one && [...one.options].find((o) => words(o) === optionText);
  if (!one || !option) throw new Error(`no ${optionText} in ${name}`);
  act(() => {
    one.value = option.value;
    one.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

async function openJob(rowNow = row(), detailNow = detail()) {
  const reads = answersFor(rowNow, detailNow);
  vi.setSystemTime(new Date(NOON));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <JobsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
  await press(rowOf("AC service call"));
  return reads;
}

async function openEdit(rowNow = row(), detailNow = detail()) {
  const reads = await openJob(rowNow, detailNow);
  await press(inDrawer("Edit job"));
  return reads;
}

beforeEach(() => {
  vi.useFakeTimers();
  api.answers = {};
  api.sent.length = 0;
  auth.businesses = { [A]: ["job.view_all", "customer.view", "job.create"] };
  auth.userId = ME;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Web Edit job drawer (B273)", () => {
  const shownFor = async (status: JobListItem["status"]) => {
    await openJob(row({ status }), detail({ status }));
    const there = inDrawer("Edit job") !== undefined;
    act(() => root.unmount());
    root = createRoot(host);
    return there;
  };

  it("Given an open job (new, offered, accepted, on the way, arrived) and an owner with `job.create`, when the job drawer shows, then its footer has Edit job", async () => {
    const seen = [];

    for (const status of ["new", "offered", "accepted", "on_the_way", "arrived"] as const) {
      seen.push(await shownFor(status));
    }

    expect(seen).toEqual([true, true, true, true, true]);
  });

  it("Given a done or canceled job, when the job drawer shows, then there is no Edit job", async () => {
    const seen = [];

    for (const status of ["done", "canceled"] as const) {
      seen.push(await shownFor(status));
    }

    expect(seen).toEqual([false, false]);
  });

  it(`Given accepted job ${NO} held by Dani, type AC service call, at 4:30 PM today with length 90, when the owner clicks Edit job, then the drawer shows "Edit job · ${NO}", the Job card "${NO} · Dani · offered jobs get the new time", Job type AC service call, Date "Today, Dec 20", Start time "4:30 PM", Length 1 h 30 min picked, the push line, and Cancel and Save changes`, async () => {
    await openJob();

    await press(inDrawer("Edit job"));

    expect(drawerText()).toContain(`Edit job · ${NO}`);
    expect(drawerText()).toContain(`${NO} · Dani · offered jobs get the new time`);
    expect([
      picked("jobTypeId"),
      words(drawer()?.querySelector('[name="date"]')),
      picked("startTime"),
    ]).toEqual(["AC service call", "Today, Dec 20", "4:30 PM"]);
    expect(chips().map((one) => words(one))).toEqual(["1 h", "1 h 30 min", "2 h", "Other"]);
    expect(pickedChips()).toEqual(["1 h 30 min"]);
    expect(drawerText()).toContain(
      "Dani gets a push with the new time. If Dani is busy then, you see the same overlap check as New job.",
    );
    expect(inDrawer("Cancel")).toBeDefined();
    expect(inDrawer("Save changes")).toBeDefined();
  });

  it("Given a job no one holds, when Edit job opens, then there is no push line", async () => {
    await openEdit(
      row({ status: "offered", techId: null, techName: null }),
      detail({ status: "offered", techId: null, techName: null }),
    );

    const text = drawerText();

    expect(text).toContain(`Edit job · ${NO}`);
    expect(text).not.toContain("gets a push with the new time");
  });

  it("Given the owner picks job type Lockout (30 min), when the Job card shows, then Length goes to that type's length (Other · 30 min)", async () => {
    await openEdit();

    await choose("jobTypeId", "Lockout");

    expect(pickedChips()).toEqual(["Other · 30 min"]);
  });

  it("Given the owner picks Lockout and does not touch Length, when they click Save changes, then editJob is sent with `jobTypeId` (Lockout), `customFields` {} and no `durationMinutes`", async () => {
    await openEdit();
    api.answers.editJob = () => ok({ job: {}, techNotified: true });
    await choose("jobTypeId", "Lockout");

    await press(inDrawer("Save changes"));

    expect(edits().map((one) => [one.params, one.body])).toEqual([
      [{ jobId: JOB }, { businessId: A, jobTypeId: LOCKOUT, customFields: {} }],
    ]);
  });

  it("Given the owner picks Lockout then clicks 2 h, when they click Save changes, then editJob is sent with `jobTypeId`, `customFields` {} and `durationMinutes` 120", async () => {
    await openEdit();
    api.answers.editJob = () => ok({ job: {}, techNotified: true });
    await choose("jobTypeId", "Lockout");
    await press(chips().find((one) => words(one) === "2 h"));

    await press(inDrawer("Save changes"));

    expect(edits().map((one) => one.body)).toEqual([
      { businessId: A, jobTypeId: LOCKOUT, customFields: {}, durationMinutes: 120 },
    ]);
  });

  it("Given the owner changes the start time to 5:00 PM, when they click Save changes, then editJob is sent with only `scheduledAt` (5:00 PM in the business zone, as UTC)", async () => {
    await openEdit();
    api.answers.editJob = () => ok({ job: {}, techNotified: true });
    await choose("startTime", "5:00 PM");

    await press(inDrawer("Save changes"));

    expect(edits().map((one) => one.body)).toEqual([{ businessId: A, scheduledAt: FIVE_PM }]);
  });

  it("Given the owner changes nothing, when they click Save changes, then nothing is sent and the drawer shows the job again", async () => {
    await openEdit();

    await press(inDrawer("Save changes"));

    expect(edits()).toEqual([]);
    expect(drawerText()).not.toContain(`Edit job · ${NO}`);
    expect(inDrawer("Edit job")).toBeDefined();
  });

  it("Given the owner clicks Cancel, when the drawer shows the job again, then nothing was sent", async () => {
    await openEdit();
    await choose("startTime", "5:00 PM");

    await press(inDrawer("Cancel"));

    expect(drawerText()).not.toContain(`Edit job · ${NO}`);
    expect(inDrawer("Edit job")).toBeDefined();
    expect(edits()).toEqual([]);
  });

  it("Given the save answers `edited`, when it comes back, then the drawer shows the job with the new time and the jobs table shows it too", async () => {
    const reads = await openEdit();
    api.answers.editJob = () => {
      reads.moveTo(FIVE_PM);
      return ok({ job: {}, techNotified: true });
    };
    await choose("startTime", "5:00 PM");

    await press(inDrawer("Save changes"));

    expect(drawerText()).not.toContain(`Edit job · ${NO}`);
    expect(drawerText()).toContain("5:00 PM");
    expect(words(rowOf("AC service call"))).toContain("5:00 PM");
  });

  it('Given the save answers 409 `tech_busy`, when it comes back, then a dialog shows the calendar\'s Tech busy words ("Dani is busy then", the busy job and overlap, or "Dani has another job then.") with "Change time" and "Save anyway"', async () => {
    await openEdit();
    api.answers.editJob = () => techBusy;
    await choose("startTime", "5:00 PM");

    await press(inDrawer("Save changes"));

    const busy = busyDialog();
    expect(words(busy)).toContain("Dani is busy then");
    expect(words(busy)).toContain("Dani has another job then.");
    expect(busy && named(busy, "Change time")).toBeDefined();
    expect(busy && named(busy, "Save anyway")).toBeDefined();
  });

  it("Given that dialog, when the owner clicks Save anyway, then editJob is sent again with `allowOverlap` true", async () => {
    await openEdit();
    const answers = [techBusy, ok({ job: {}, techNotified: true })];
    api.answers.editJob = () => answers.shift();
    await choose("startTime", "5:00 PM");
    await press(inDrawer("Save changes"));

    const busy = busyDialog();
    await press(busy && named(busy, "Save anyway"));

    expect(edits().map((one) => one.body)).toEqual([
      { businessId: A, scheduledAt: FIVE_PM },
      { businessId: A, scheduledAt: FIVE_PM, allowOverlap: true },
    ]);
  });

  it("Given that dialog, when the owner clicks Change time, then the dialog closes, nothing is sent and the drawer keeps the owner's changes", async () => {
    await openEdit();
    api.answers.editJob = () => techBusy;
    await choose("startTime", "5:00 PM");
    await press(inDrawer("Save changes"));

    const busy = busyDialog();
    await press(busy && named(busy, "Change time"));

    expect(busy).toBeDefined();
    expect(busyDialog()).toBeUndefined();
    expect(edits()).toHaveLength(1);
    expect(drawerText()).toContain(`Edit job · ${NO}`);
    expect(picked("startTime")).toBe("5:00 PM");
  });

  // Spec: agent-os/specs/2026-12-25-1700-qa-form-fixes (B622)
  it("Given Other is picked, then What is the job? shows; empty it stops the save and says so, filled it is sent", async () => {
    await openEdit();
    await choose("jobTypeId", "Other");
    const what = () => drawer()?.querySelector<HTMLInputElement>('[name="customFields.what"]');
    const label = words(what()?.closest("div")?.parentElement);

    await press(inDrawer("Save changes"));
    const problem = words(drawer()?.querySelector('[data-error="customFields.what"]'));
    const before = edits().length;
    act(() => {
      const box = what() as HTMLInputElement;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, "Gate");
      box.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press(inDrawer("Save changes"));

    expect(label).toContain("What is the job?");
    expect([problem, before]).toEqual(["Required", 0]);
    expect(edits()[0]?.body).toEqual({
      businessId: A,
      jobTypeId: OTHER,
      customFields: { what: "Gate" },
    });
  });

  it("Given a job type with a required custom field, when the save answers 400 with path `customFields.<key>`, then its message shows under Job type and the drawer stays in Edit job", async () => {
    await openEdit();
    api.answers.editJob = () =>
      failed(400, "validation_failed", [
        { path: "customFields.key_code", message: "Key code is required" },
      ]);
    await choose("jobTypeId", "Lockout");

    await press(inDrawer("Save changes"));

    expect(words(field("jobTypeId"))).toContain("Key code is required");
    expect(drawerText()).toContain(`Edit job · ${NO}`);
  });

  it("Given the save answers 400 with path `durationMinutes`, when it comes back, then its message shows under Length", async () => {
    await openEdit();
    api.answers.editJob = () =>
      failed(400, "validation_failed", [
        { path: "durationMinutes", message: "Pick a length up to 24 hours" },
      ]);
    await press(chips().find((one) => words(one) === "2 h"));

    await press(inDrawer("Save changes"));

    expect(words(field("durationMinutes"))).toContain("Pick a length up to 24 hours");
  });
});

describe("Permissions (web Edit job)", () => {
  it("Given a signed-in user without `job.create` in the job's business, when the job drawer shows, then there is no Edit job (display only; the API checks every call)", async () => {
    auth.businesses = {
      [A]: ["job.view_all", "customer.view"],
      [B]: ["job.view_all", "job.create"],
    };

    await openJob();

    expect(drawerText()).toContain("AC service call");
    expect(inDrawer("Edit job")).toBeUndefined();
  });

  it('Given an owner of business A, when the edit sends a job of business B, then the API answers 404 and the job is unchanged (the screen shows "This job can\'t be edited anymore.")', async () => {
    await openEdit();
    api.answers.editJob = () => failed(404, "not_found");
    await choose("startTime", "5:00 PM");

    await press(inDrawer("Save changes"));

    expect(document.body.textContent).toContain("This job can't be edited anymore.");
  });
});
