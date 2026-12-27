// Spec: agent-os/specs/2026-12-18-1645-web-member-actions (Drawer, Save share, Turn off, Turned
// off, Errors, Permissions). Design: design/web/new-team-actions-job-money-insights-and-log-in-web
// (Member drawer Turned on and Turned off, Turn off tech Confirm). The Team page with its hooks
// in happy-dom as the owner opens a tech and changes them. No network: getApi is a fake that
// answers by route id; the signed in person is a fake.
// Lives next to MemberDrawer; it renders the whole TeamPage from the feature door.
// Assumed markup: a tech's `<tbody><tr>` opens the shared panel of @jovi/ui/web (B469: `role="region"`
// beside the page, "dialog" over it; its title the tech's name); the share choices are radio inputs
// inside `<label>`s ("Business default 35%", "Only for Dani ..."); the custom percent shows as "40%"
// between buttons labelled "Lower share" and "Raise share"; "Save share" (only after a change), "Close",
// "Turn off", "Turn back on" are buttons; the turn
// off confirm is the shared Dialog with `role="alertdialog"`.
import type { JobListItem, PendingInvite, TeamMember } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { tablePage } from "../../../../test/jobs-table.fake";
import { TeamPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const OWNER = ["team.manage", "business.manage", "job.view_all"] as const;
const DANI = "0193b6a0-7c00-7000-8000-0000000000d1";

type Input = { query?: Record<string, unknown>; body?: Record<string, unknown> };
type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string } };

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, readonly string[]> }));
vi.mock("../../auth", () => ({
  useBusinesses: () => auth.businesses,
  useUserId: () => null,
}));

const member = (parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: DANI,
  name: "Dani Levi",
  phone: "+12145550142",
  roleKey: "technician",
  roleName: "Technician",
  manages: false,
  takesJobs: true,
  active: true,
  techPercent: 40,
  percentInUse: 40,
  openJobs: 0,
  loginEmail: null,
  notes: null,
  ...parts,
});

const owner = () =>
  member({
    userId: "0193b6a0-7c00-7000-8000-0000000000a1",
    name: "Avi Cohen",
    phone: "+17185550100",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
  });

const mike = () =>
  member({
    userId: "0193b6a0-7c00-7000-8000-0000000000e1",
    name: "Mike Ortiz",
    phone: "+13475550177",
    techPercent: null,
    percentInUse: 35,
  });

const job = (number: number, type: string, start: string): JobListItem => ({
  id: `0193b6a0-7c00-7000-8000-0000000${number}`,
  businessId: A,
  number,
  status: "accepted",
  urgent: false,
  jobType: { name: type, icon: "wrench" },
  customerId: "0193b6a0-7c00-7000-8000-0000000000c1",
  customerName: "Ana Diaz",
  address: null,
  techId: DANI,
  techName: "Dani Levi",
  start,
  closedAt: null,
  amountCents: null,
  paymentMethod: null,
  unpaidInvoice: null,
});

const failed = (code: string, status?: number): Result => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code },
});

const splitOf = (defaultTechPercent: number): Result => ({
  ok: true,
  value: { split: { businessId: A, defaultTechPercent } },
});

/** What the fake API answers. Tests change these before or between presses. */
const world = {
  dani: member(),
  // getBusinessSplit (B254): the business default the drawer shows.
  split: (): Result | Promise<Result> => splitOf(35),
  members: (): Result | Promise<Result> => ({
    ok: true,
    value: { members: [owner(), mike(), world.dani] },
  }),
  action: (_route: string, _input: Input): Result | Promise<Result> => ({
    ok: true,
    value: { member: { businessId: A, userId: DANI, active: true } },
  }),
  jobs: (): Result | Promise<Result> => ({
    ok: true,
    value: {
      items: [
        // 4:30 PM and 9:00 AM in Chicago (UTC-6 in December).
        job(10047, "AC service call", "2026-12-18T22:30:00.000Z"),
        job(10049, "Drain cleaning", "2026-12-19T15:00:00.000Z"),
      ],
      nextCursor: null,
      totals: [],
    },
  }),
};

let invites: PendingInvite[] = [];

const ACTIONS = new Set(["setMemberPercent", "disableMember", "enableMember", "eraseMember"]);

function answer(route: string, input: unknown): Result | Promise<Result> {
  if (route === "listMembers") return world.members();
  if (route === "listInvites") return { ok: true, value: { invites } };
  // B305: an owner with team.erase also reads past members; none here.
  if (route === "listPastMembers") return { ok: true, value: { pastMembers: [] } };
  if (route === "getBusinessSplit") return world.split();
  if (ACTIONS.has(route)) return world.action(route, input as Input);
  if (route === "searchJobs") return world.jobs();
  if (route === "getCalendar") {
    return {
      ok: true,
      value: { timeZone: "America/Chicago", from: "2026-12-18", days: 1, techs: [], jobs: [] },
    };
  }
  // B469: the panel's Balance and Today; none here.
  if (route === "listBalances") return { ok: true, value: { balances: [] } };
  if (route === "searchJobsTable") return { ok: true, value: tablePage([]) };
  return failed("not_found", 404);
}

/** A promise the test settles by hand: the answer "has not come" until then. */
function later() {
  let settleWith: (result: Result) => void = () => undefined;
  const promise = new Promise<Result>((resolve) => {
    settleWith = resolve;
  });
  return { promise, settleWith };
}

let host: HTMLElement;
let root: Root;

/** Over 50 ms: a closed panel leaves the page two frames later. */
const settle = async () => {
  for (let i = 0; i < 12; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open() {
  vi.setSystemTime(new Date("2026-12-18T16:00:00Z"));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <TeamPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => words(document.body);
const drawer = () =>
  document.querySelector<HTMLElement>('[role="dialog"], [role="region"][aria-labelledby]');
const confirm = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const named = (scope: ParentNode | null, name: string) =>
  [...(scope?.querySelectorAll("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const inDrawer = (name: string) => named(drawer(), name);
const inConfirm = (name: string) => named(confirm(), name);
const rowOf = (text: string) =>
  [...host.querySelectorAll<HTMLTableRowElement>("tbody tr")].find((row) =>
    words(row).includes(text),
  );
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);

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

async function openDani() {
  await open();
  await press(rowOf("Dani Levi"));
}

beforeEach(() => {
  vi.useFakeTimers();
  api.calls.length = 0;
  api.answer = answer;
  world.dani = member();
  invites = [];
  world.members = () => ({ ok: true, value: { members: [owner(), mike(), world.dani] } });
  world.split = () => splitOf(35);
  world.action = () => ({
    ok: true,
    value: { member: { businessId: A, userId: DANI, active: true } },
  });
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("member drawer", () => {
  it("Given a tech row, when the owner clicks it, then the drawer opens titled with the tech's name and its head has the role and phone", async () => {
    await openDani();

    const panel = drawer();
    expect(words(panel?.querySelector("h2"))).toBe("Dani Levi");
    expect(words(panel)).toContain("Technician · active");
    expect(words(panel)).toContain("214-555-0142");
  });

  it("Given an owner row or an invite row, when it shows, then no tech opens: the owner's opens nothing, the invite's its own panel (B479)", async () => {
    invites = [
      {
        id: "0193b6a0-7c00-7000-8000-0000000000b1",
        name: "Rosa Lima",
        phone: "+19295550144",
        email: null,
        channel: null,
        techPercent: 35,
        sentAt: "2026-12-15T18:00:00.000Z",
        expiresAt: "2026-12-22T18:00:00.000Z",
        expired: false,
      },
    ];
    await open();

    await press(rowOf("Avi Cohen"));
    const byOwner = drawer();
    await press(rowOf("Rosa Lima"));

    expect(byOwner).toBeNull();
    expect(words(drawer()?.querySelector("h2"))).toBe("Rosa Lima");
    expect(words(drawer())).not.toContain("Tech share");
    const openers = ["Avi Cohen", "Rosa Lima", "Dani Levi"].map(
      (name) => rowOf(name)?.querySelectorAll("button[data-row-open]").length,
    );
    expect(openers).toEqual([0, 1, 1]);
  });

  it('Given a tech at 40% and a member who follows a 35% default, when the drawer opens, then "Only for Dani" is picked at "40%" and "Business default" reads "35%"', async () => {
    await openDani();

    expect(choice("Only for Dani").checked).toBe(true);
    expect(choice("Business default").checked).toBe(false);
    expect(words(choice("Business default").closest("label"))).toContain("35%");
    expect(words(inDrawer("Raise share")?.parentElement)).toBe("40%");
  });

  it('Given a tech who follows the default, when the drawer opens, then "Business default" is picked', async () => {
    world.dani = member({ techPercent: null, percentInUse: 35 });

    await openDani();

    expect(choice("Business default").checked).toBe(true);
  });

  it("Given the custom percent, when the owner presses plus at 100 or minus at 0, then it stays at 100 or 0, and each other press moves it by 1", async () => {
    world.dani = member({ techPercent: 100, percentInUse: 100 });
    await openDani();

    const stepper = () => words(inDrawer("Raise share")?.parentElement);
    await press(inDrawer("Raise share"));
    const atTop = stepper();
    await press(inDrawer("Lower share"));

    expect(atTop).toBe("100%");
    expect(stepper()).toBe("99%");
  });

  it("Given the owner picks Custom from the default, when it shows, then it starts at the percent in use", async () => {
    world.dani = member({ techPercent: null, percentInUse: 35 });
    await openDani();

    await press(choice("Only for Dani"));

    expect(choice("Only for Dani").checked).toBe(true);
    expect(words(inDrawer("Raise share")?.parentElement)).toBe("35%");
  });
});

describe("member drawer save", () => {
  it("Given nothing changed, when the drawer shows, then there is no Save share", async () => {
    await openDani();

    expect(choice("Only for Dani").checked).toBe(true);
    expect(inDrawer("Save share")).toBeUndefined();
  });

  it('Given the owner sets 41% and presses Save share, then `POST /v1/members/percent` is sent once with the business id, the tech\'s id and `techPercent` 41, the team is read again and the panel stays open with "Share saved"', async () => {
    world.action = () => {
      world.dani = member({ techPercent: 41, percentInUse: 41 });
      return {
        ok: true,
        value: { member: { businessId: A, userId: DANI, techPercent: 41, percentInUse: 41 } },
      };
    };
    await openDani();
    const readsBefore = callsOf("listMembers").length;

    await press(inDrawer("Raise share"));
    await press(inDrawer("Save share"));

    expect(callsOf("setMemberPercent")).toEqual([
      { body: { businessId: A, userId: DANI, techPercent: 41 } },
    ]);
    expect(callsOf("listMembers").length).toBeGreaterThan(readsBefore);
    expect(words(drawer()?.querySelector("h2"))).toBe("Dani Levi");
    expect(words(drawer())).toContain("Share saved");
    expect(words(inDrawer("Raise share")?.parentElement)).toBe("41%");
    expect(inDrawer("Save share")).toBeUndefined();
  });

  it("Given the owner picks Business default and presses Save, then `techPercent` null is sent", async () => {
    await openDani();

    await press(choice("Business default"));
    await press(inDrawer("Save share"));

    expect(callsOf("setMemberPercent")).toEqual([
      { body: { businessId: A, userId: DANI, techPercent: null } },
    ]);
  });

  it("Given Save was pressed, when the answer has not come, then a second press sends nothing", async () => {
    const wait = later();
    world.action = () => wait.promise;
    await openDani();
    await press(inDrawer("Raise share"));
    const save = inDrawer("Save share");

    act(() => save?.click());
    act(() => save?.click());
    await settle();

    expect(callsOf("setMemberPercent")).toHaveLength(1);
    expect(inDrawer("Saving")?.getAttribute("aria-disabled")).toBe("true");
  });
});

describe("turn off", () => {
  it('Given a turned on tech, when the drawer shows, then Access reads "Dani can log in and take jobs" with "Turn off"', async () => {
    await openDani();

    expect(words(drawer())).toContain("Dani can log in and take jobs");
    expect(inDrawer("Turn off")).toBeDefined();
  });

  it('Given the owner presses "Turn off" in the panel, when the confirm opens, then it reads "Turn off Dani?", the keep choice "Keep Dani on" comes before "Turn off", and nothing is sent yet', async () => {
    await openDani();

    await press(inDrawer("Turn off"));

    const names = [...(confirm()?.querySelectorAll("button") ?? [])].map(words);
    expect(words(confirm())).toContain("Turn off Dani?");
    expect(names.indexOf("Keep Dani on")).toBeGreaterThanOrEqual(0);
    expect(names.indexOf("Keep Dani on")).toBeLessThan(names.indexOf("Turn off"));
    expect(callsOf("disableMember")).toHaveLength(0);
  });

  it('Given Dani holds 2 open jobs, when the confirm opens, then `POST /v1/jobs/search` asks the business\'s accepted, on the way and arrived jobs of Dani, and the box lists each as "#10047 · AC service call · Dec 18, 4:30 PM" in the business time zone', async () => {
    world.dani = member({ openJobs: 2 });
    await openDani();

    await press(inDrawer("Turn off"));

    expect(callsOf("searchJobs")).toEqual([
      {
        body: {
          businessId: A,
          techIds: [DANI],
          statuses: ["accepted", "on_the_way", "arrived"],
          limit: 25,
        },
      },
    ]);
    const box = words(confirm());
    expect(box).toContain("2 open jobs");
    expect(box).toContain("#10047 · AC service call · Dec 18, 4:30 PM");
    expect(box).toContain("#10049 · Drain cleaning · Dec 19, 9:00 AM");
  });

  // B256, spec agent-os/specs/2026-12-18-2100-tech-off-unassign: only jobs not yet started go back.
  it('Given Dani holds an accepted job and an on the way job, when the confirm\'s jobs load, then the box reads "1 open job will need a tech again" over the accepted job\'s line and "1 started job stays with Dani" over the on the way job\'s line', async () => {
    world.dani = member({ openJobs: 2 });
    const allAccepted = world.jobs;
    onTestFinished(() => {
      world.jobs = allAccepted;
    });
    world.jobs = () => ({
      ok: true,
      value: {
        items: [
          job(10047, "AC service call", "2026-12-18T22:30:00.000Z"),
          { ...job(10049, "Drain cleaning", "2026-12-19T15:00:00.000Z"), status: "on_the_way" },
        ],
        nextCursor: null,
        totals: [],
      },
    });
    await openDani();

    await press(inDrawer("Turn off"));

    const box = words(confirm());
    const back = box.indexOf("1 open job will need a tech again");
    const accepted = box.indexOf("#10047 · AC service call");
    const stay = box.indexOf("1 started job stays with Dani");
    const started = box.indexOf("#10049 · Drain cleaning");
    expect(back).toBeGreaterThanOrEqual(0);
    expect(back).toBeLessThan(accepted);
    expect(accepted).toBeLessThan(stay);
    expect(stay).toBeLessThan(started);
  });

  // Spec: agent-os/specs/2026-12-23-1331-one-status-word (B481).
  it("Given a tech with open jobs, when the owner turns them off, then the dialog says the jobs will need a tech again", async () => {
    world.dani = member({ openJobs: 2 });
    await openDani();

    await press(inDrawer("Turn off"));

    expect(words(confirm())).toContain("2 open jobs will need a tech again");
    expect(words(confirm())).not.toMatch(/unassigned/i);
  });

  it("Given Dani holds no open job, when the confirm opens, then no job search is sent and no box shows", async () => {
    await openDani();

    await press(inDrawer("Turn off"));

    expect(callsOf("searchJobs")).toHaveLength(0);
    expect(words(confirm())).not.toContain("open job");
  });

  it('Given the owner presses "Keep Dani on", then the confirm closes and nothing is sent', async () => {
    await openDani();
    await press(inDrawer("Turn off"));

    await press(inConfirm("Keep Dani on"));

    expect(confirm()).toBeNull();
    expect(callsOf("disableMember")).toHaveLength(0);
  });

  it('Given the owner presses "Turn off", then `POST /v1/members/disable` is sent once with the business id and Dani\'s id, the confirm closes and the team is read again', async () => {
    await openDani();
    await press(inDrawer("Turn off"));
    const readsBefore = callsOf("listMembers").length;
    world.dani = member({ active: false });

    await press(inConfirm("Turn off"));

    expect(callsOf("disableMember")).toEqual([{ body: { businessId: A, userId: DANI } }]);
    expect(confirm()).toBeNull();
    expect(callsOf("listMembers").length).toBeGreaterThan(readsBefore);
    expect(words(drawer())).toContain("Technician · turned off");
  });
});

describe("turned off", () => {
  it('Given a turned off tech, when the drawer shows, then the head reads "Technician · turned off", Access reads "Dani can\'t log in here or get offers. Past jobs and money stay." and "Turn back on", the share choices are off and there is no Save share', async () => {
    world.dani = member({ active: false });

    await openDani();

    expect(words(drawer())).toContain("Technician · turned off");
    expect(words(drawer())).toContain(
      "Dani can't log in here or get offers. Past jobs and money stay.",
    );
    expect(inDrawer("Turn back on")).toBeDefined();
    expect(choice("Business default").disabled).toBe(true);
    expect(choice("Only for Dani").disabled).toBe(true);
    expect(inDrawer("Raise share")?.disabled).toBe(true);
    expect(inDrawer("Save share")).toBeUndefined();
  });

  it('Given the owner presses "Turn back on", then `POST /v1/members/enable` is sent once with the business id and Dani\'s id and the team is read again', async () => {
    world.dani = member({ active: false });
    await openDani();
    const readsBefore = callsOf("listMembers").length;

    await press(inDrawer("Turn back on"));

    expect(callsOf("enableMember")).toEqual([{ body: { businessId: A, userId: DANI } }]);
    expect(callsOf("listMembers").length).toBeGreaterThan(readsBefore);
  });
});

describe("member action errors", () => {
  it('Given turn off answers 409 `protected_member`, when it lands, then the confirm stays and reads "This person can\'t be turned off."', async () => {
    world.action = () => failed("protected_member", 409);
    await openDani();
    await press(inDrawer("Turn off"));

    await press(inConfirm("Turn off"));

    expect(words(confirm())).toContain("This person can't be turned off.");
  });

  it('Given an action gets no answer, when it lands, then it reads "Check your connection and try again." and the button works again', async () => {
    world.action = () => failed("service_unavailable");
    await openDani();
    await press(inDrawer("Raise share"));

    await press(inDrawer("Save share"));

    expect(words(drawer())).toContain("Check your connection and try again.");
    expect(inDrawer("Save share")?.disabled).toBe(false);
  });

  it("Given any member action answers 403 or 404, when it lands, then the drawer closes and no member names or phones stay on screen", async () => {
    world.action = () => failed("not_found", 404);
    await openDani();

    await press(inDrawer("Turn off"));
    await press(inConfirm("Turn off"));

    expect(drawer()).toBeNull();
    expect(confirm()).toBeNull();
    for (const old of ["Avi Cohen", "Dani Levi", "214-555-0142", "Mike Ortiz"]) {
      expect(shown()).not.toContain(old);
    }
  });
});

describe("member action in flight", () => {
  /** Dani's Save is sent and waits; the owner closes her drawer and opens Mike's. */
  async function saveThenOpenMike() {
    const wait = later();
    world.action = () => wait.promise;
    await openDani();
    await press(inDrawer("Raise share"));
    await press(inDrawer("Save share"));
    await press(inDrawer("Close"));
    await press(rowOf("Mike Ortiz"));
    expect(words(drawer()?.querySelector("h2"))).toBe("Mike Ortiz");
    return wait;
  }

  it("Given Dani's Save has not answered and the owner closes her drawer and opens Mike's, when Dani's save lands, then Mike's drawer stays open", async () => {
    const wait = await saveThenOpenMike();

    act(() => wait.settleWith({ ok: true, value: { member: { businessId: A, userId: DANI } } }));
    await settle();

    expect(words(drawer()?.querySelector("h2"))).toBe("Mike Ortiz");
  });

  it("Given Dani's Save has not answered and the owner closes her drawer and opens Mike's, when Dani's save fails, then Mike's drawer shows no error", async () => {
    const wait = await saveThenOpenMike();

    act(() => wait.settleWith(failed("service_unavailable")));
    await settle();

    expect(words(drawer()?.querySelector("h2"))).toBe("Mike Ortiz");
    expect(words(drawer())).not.toContain("Check your connection and try again.");
  });
});

describe("member action permissions", () => {
  it("Given the owner of A, when a member action is sent, then it carries A's id", async () => {
    world.dani = member({ active: false });
    await openDani();

    await press(inDrawer("Turn back on"));

    const all = [...callsOf("enableMember"), ...callsOf("listMembers")];
    expect(all.length).toBeGreaterThan(0);
    for (const call of all) {
      expect(call.body?.businessId ?? call.query?.businessId).toBe(A);
    }
  });
});

// Spec: agent-os/specs/2026-12-18-2010-default-share-read (Web member drawer). The default comes
// from `GET /v1/businesses/{businessId}/split` (getBusinessSplit), not from the members.
describe("member drawer business default", () => {
  const defaultLabel = () => words(choice("Business default").closest("label"));

  it("Given every tech of A has a custom percent and A's default is 40, when the owner opens a tech's drawer, then \"Business default\" reads 40%", async () => {
    world.dani = member({ techPercent: 50, percentInUse: 50 });
    world.members = () => ({
      ok: true,
      value: { members: [{ ...owner(), techPercent: 50, percentInUse: 50 }, world.dani] },
    });
    world.split = () => splitOf(40);

    await openDani();

    expect(defaultLabel()).toContain("40%");
  });

  it('Given a tech who follows the default shows 35% in use but the split read answers 40, when the drawer opens, then "Business default" reads 40% (the read wins)', async () => {
    world.split = () => splitOf(40);

    await openDani();

    expect(defaultLabel()).toContain("40%");
    expect(defaultLabel()).not.toContain("35%");
  });

  it('Given the split read has not answered or failed, when the drawer opens, then "Business default" shows no number and Save still works', async () => {
    const pending = later();
    world.split = () => pending.promise;
    await openDani();
    const waiting = defaultLabel();
    await press(inDrawer("Raise share"));
    await press(inDrawer("Save share"));
    const savesWaiting = callsOf("setMemberPercent");
    act(() => root.unmount());
    root = createRoot(host);
    api.calls.length = 0;
    world.split = () => failed("internal_error", 500);
    await openDani();
    const broken = defaultLabel();

    await press(inDrawer("Raise share"));
    await press(inDrawer("Save share"));

    expect(callsOf("getBusinessSplit").length).toBeGreaterThan(0);
    expect(waiting).not.toMatch(/\d+%/);
    expect(broken).not.toMatch(/\d+%/);
    expect(savesWaiting.map((call) => call.body?.techPercent)).toEqual([41]);
    expect(callsOf("setMemberPercent").map((call) => call.body?.techPercent)).toEqual([41]);
    expect(words(drawer())).not.toContain("Check your connection and try again.");
  });

  it("Given the owner of A opens the Team page, when the split is read, then `GET /v1/businesses/{A}/split` is sent with A's id", async () => {
    auth.businesses = { [A]: OWNER };

    await openDani();

    const reads = callsOf("getBusinessSplit");
    expect(reads.length).toBeGreaterThan(0);
    for (const read of reads) expect(read).toEqual({ params: { businessId: A } });
  });
});

// Spec: agent-os/specs/2026-12-20-1946-web-erase-removed-tech (B282). Design:
// design/web/new-job-edit-money-fixes-erase-and-setup-web (team-member-drawer-erase.png,
// team-erase-confirm.png). Key Pro is A (the business the Team page shows); Lock Co is B.
// Assumed markup: an "Erase personal data" card under Access in the drawer with an
// "Erase Dani's data" button; the confirm is the shared Dialog with `role="alertdialog"`, titled
// "Erase Dani's data?" with "Keep data" and "Erase for good" buttons.
describe("erase card", () => {
  const ERASER = [...OWNER, "team.erase"] as const;
  const erased = (): Result => ({
    ok: true,
    value: { member: { businessId: A, userId: DANI, erasedAt: "2026-12-20T18:00:00.000Z" } },
  });

  beforeEach(() => {
    auth.businesses = { [A]: ERASER };
    world.dani = member({ active: false });
    world.action = () => erased();
  });

  async function openConfirm() {
    await openDani();
    await press(inDrawer("Erase Dani's data"));
  }

  it('Given Dani is turned off and the owner\'s actions for Key Pro hold team.erase, when the owner opens Dani\'s drawer, then an Erase personal data card shows under Access with "For a removed tech who asked to be deleted", the erase words naming Dani and an "Erase Dani\'s data" button', async () => {
    await openDani();

    const all = words(drawer());
    const card = all.indexOf("Erase personal data");
    expect(card).toBeGreaterThan(all.indexOf("Access"));
    expect(all).toContain("For a removed tech who asked to be deleted");
    expect(all).toContain("Erases Dani's data in your business.");
    expect(all).not.toContain("GPS points");
    expect(inDrawer("Erase Dani's data")).toBeDefined();
  });

  it("Given Dani is turned on, when the owner opens her drawer, then no Erase card shows", async () => {
    world.dani = member({ active: true });

    await openDani();

    expect(words(drawer())).toContain("Dani Levi");
    expect(words(drawer())).not.toContain("Erase personal data");
    expect(inDrawer("Erase Dani's data")).toBeUndefined();
  });

  it("Given a member with no name, when the drawer shows the Erase card, then the words and button name the phone", async () => {
    world.dani = member({ active: false, name: null });
    await open();

    await press(rowOf("214-555-0142"));

    expect(words(drawer())).toContain("Erases 214-555-0142's data in your business.");
    expect(inDrawer("Erase 214-555-0142's data")).toBeDefined();
  });

  it("Given the Erase card, when the owner presses Erase Dani's data, then the \"Erase Dani's data?\" confirm shows the can't be undone words, \"Erases Dani's data in your business\", Keep data and Erase for good, and nothing is sent", async () => {
    await openConfirm();

    const box = words(confirm());
    expect(box).toContain("Erase Dani's data?");
    expect(box).toContain("This can't be undone. Money lines and past jobs stay");
    expect(box).toContain("What is erased");
    expect(box).toContain("Erases Dani's data in your business");
    expect(box).not.toContain("Name, phone, email");
    expect(box).not.toContain("GPS points on every job");
    expect(inConfirm("Keep data")).toBeDefined();
    expect(inConfirm("Erase for good")).toBeDefined();
    expect(callsOf("eraseMember")).toHaveLength(0);
  });

  it("Given the confirm, when the owner presses Keep data, then it closes and nothing is sent", async () => {
    await openConfirm();

    await press(inConfirm("Keep data"));

    expect(confirm()).toBeNull();
    expect(callsOf("eraseMember")).toHaveLength(0);
  });

  it("Given the confirm, when the owner presses Erase for good, then one POST /v1/members/erase is sent with Key Pro's id and Dani's user id", async () => {
    await openConfirm();

    await press(inConfirm("Erase for good"));

    expect(callsOf("eraseMember")).toEqual([{ body: { businessId: A, userId: DANI } }]);
  });

  it("Given Erase for good was pressed, when it is pressed again before the answer, then no second call is sent", async () => {
    const wait = later();
    world.action = () => wait.promise;
    await openConfirm();
    const erase = inConfirm("Erase for good");

    act(() => erase?.click());
    act(() => erase?.click());
    await settle();

    expect(callsOf("eraseMember")).toHaveLength(1);
  });

  it("Given the erase answers 200, when the team reads again without Dani, then the confirm and drawer close and Dani's row is gone", async () => {
    await openConfirm();
    const readsBefore = callsOf("listMembers").length;
    world.action = () => {
      world.members = () => ({ ok: true, value: { members: [owner(), mike()] } });
      return erased();
    };

    await press(inConfirm("Erase for good"));

    expect(callsOf("listMembers").length).toBeGreaterThan(readsBefore);
    expect(confirm()).toBeNull();
    expect(drawer()).toBeNull();
    expect(rowOf("Dani Levi")).toBeUndefined();
    expect(rowOf("Mike Ortiz")).toBeDefined();
  });
});

describe("erase errors", () => {
  const ERASER = [...OWNER, "team.erase"] as const;

  beforeEach(() => {
    auth.businesses = { [A]: ERASER };
    world.dani = member({ active: false });
  });

  async function eraseFails(result: Result) {
    world.action = () => result;
    await openDani();
    await press(inDrawer("Erase Dani's data"));
    await press(inConfirm("Erase for good"));
  }

  it('Given the erase answers 409 member_has_started_job, when the confirm shows it, then it stays open with "Dani has a job on the way or arrived. Take it back first, then erase."', async () => {
    await eraseFails(failed("member_has_started_job", 409));

    expect(words(confirm())).toContain(
      "Dani has a job on the way or arrived. Take it back first, then erase.",
    );
  });

  it("Given the erase answers 409 protected_member, when the confirm shows it, then it says \"This person's data can't be erased.\"", async () => {
    await eraseFails(failed("protected_member", 409));

    expect(words(confirm())).toContain("This person's data can't be erased.");
  });

  it('Given the erase answers service_unavailable, when the confirm shows it, then it says "Check your connection and try again."', async () => {
    await eraseFails(failed("service_unavailable"));

    expect(words(confirm())).toContain("Check your connection and try again.");
  });

  it('Given the erase answers any other error, when the confirm shows it, then it says "The data wasn\'t erased. Try again."', async () => {
    await eraseFails(failed("internal_error", 500));

    expect(words(confirm())).toContain("The data wasn't erased. Try again.");
  });

  it("Given the erase answers 403 or 404, when it lands, then the drawer closes and the team is hidden until Try again", async () => {
    await eraseFails(failed("permission_denied", 403));
    const after403 = { drawer: drawer(), confirm: confirm(), shown: shown() };
    act(() => root.unmount());
    root = createRoot(host);

    await eraseFails(failed("not_found", 404));

    for (const seen of [after403, { drawer: drawer(), confirm: confirm(), shown: shown() }]) {
      expect(seen.drawer).toBeNull();
      expect(seen.confirm).toBeNull();
      for (const old of ["Avi Cohen", "Dani Levi", "214-555-0142", "Mike Ortiz"]) {
        expect(seen.shown).not.toContain(old);
      }
    }
    await press(named(host, "Try again"));
    expect(rowOf("Dani Levi")).toBeDefined();
  });

  it("Given the owner closed the drawer before the erase answered, when it answers with an error, then no error shows", async () => {
    const wait = later();
    world.action = () => wait.promise;
    await openDani();
    await press(inDrawer("Erase Dani's data"));
    await press(inConfirm("Erase for good"));
    await press(inDrawer("Close"));
    await press(rowOf("Mike Ortiz"));

    act(() => wait.settleWith(failed("member_has_started_job", 409)));
    await settle();

    expect(words(drawer()?.querySelector("h2"))).toBe("Mike Ortiz");
    expect(confirm()).toBeNull();
    expect(shown()).not.toContain("Take it back first, then erase.");
  });
});

describe("erase permissions", () => {
  beforeEach(() => {
    world.dani = member({ active: false });
  });

  it("Given Dani is turned off and the owner's actions for Key Pro hold team.manage but not team.erase, when the drawer opens, then no Erase card shows", async () => {
    auth.businesses = { [A]: OWNER };

    await openDani();

    expect(words(drawer())).toContain("Technician · turned off");
    expect(words(drawer())).not.toContain("Erase personal data");
    expect(inDrawer("Erase Dani's data")).toBeUndefined();
  });

  it("Given the caller holds team.erase in Lock Co but not in Key Pro, the business the Team page shows, when Dani's drawer opens, then no Erase card shows", async () => {
    auth.businesses = { [A]: OWNER, [B]: [...OWNER, "team.erase"] };

    await openDani();

    expect(words(drawer())).toContain("Technician · turned off");
    expect(words(drawer())).not.toContain("Erase personal data");
    expect(inDrawer("Erase Dani's data")).toBeUndefined();
    expect(callsOf("listMembers").every((call) => call.query?.businessId === A)).toBe(true);
  });

  it("Given rows of those who manage the business, when the owner clicks them, then no drawer and no Erase card open (unchanged from B245)", async () => {
    auth.businesses = { [A]: [...OWNER, "team.erase"] };
    await open();

    await press(rowOf("Avi Cohen"));

    expect(drawer()).toBeNull();
    expect(shown()).not.toContain("Erase personal data");
  });
});
