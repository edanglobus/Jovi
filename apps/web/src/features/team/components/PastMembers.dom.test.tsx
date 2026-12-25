// Spec: agent-os/specs/2026-12-21-0026-web-past-members-erase (B305, Web: Past members section,
// Web: Erase confirm). Design: design/web/new-job-type-share-big-exports-and-past-members-web
// (254:13008 Past members, 254:13358 Erase confirm). The whole Team page with its hooks in
// happy-dom, as the owner sees the techs who left and erases one's data. No network: getApi is a
// fake that answers by route id; the signed in person is a fake.
// Assumed markup: `TeamPage` from the feature door; the Past members section is what holds
// a heading "Past members", its sub line and a table (B348: the card of a `DataTable`), one `<tbody><tr>` per past member,
// after the team table in the page; "Erase data" is a button in the row; the confirm is the B282
// `EraseDialog` (`role="alertdialog"`), Escape closes it as Keep data does; the page's error shows
// "Try again" as a button. Dates are midday UTC, so the day is the same in every US time zone.
import type { PastMember, TeamMember } from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TeamPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const JORDAN = "0193b6a0-7c00-7000-8000-0000000000d0";
const SAM = "0193b6a0-7c00-7000-8000-0000000000d2";
const OWNER = ["team.manage", "business.manage", "job.view_all"] as const;
const ERASER = [...OWNER, "team.erase"] as const;

type Input = { query?: { businessId: string }; body?: Record<string, unknown> };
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

const member = (parts: Partial<TeamMember>): TeamMember => ({
  userId: "0193b6a0-7c00-7000-8000-0000000000c1",
  name: "Dani Levi",
  phone: "+13475550101",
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

const team = () => [
  member({
    userId: "0193b6a0-7c00-7000-8000-0000000000c0",
    name: "Avi Cohen",
    phone: "+17185550100",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
  }),
  member({}),
];

const jordan = (parts: Partial<PastMember> = {}): PastMember => ({
  userId: JORDAN,
  name: "Jordan Hayes",
  phone: "+13475550188",
  leftAt: "2026-12-03T18:00:00.000Z",
  jobs: 38,
  erasedAt: null,
  balanceCents: null,
  ...parts,
});

const failed = (code: string, status?: number): Result => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code },
});

const erased = (): Result => ({
  ok: true,
  value: { member: { businessId: A, userId: JORDAN, erasedAt: "2026-12-16T18:00:00.000Z" } },
});

/** What the fake API answers. Tests change these before or between presses. */
const world = {
  members: (): Result | Promise<Result> => ({ ok: true, value: { members: team() } }),
  past: (): Result | Promise<Result> => ({ ok: true, value: { pastMembers: [jordan()] } }),
  erase: (_input: Input): Result | Promise<Result> => erased(),
};

function answer(route: string, input: unknown): Result | Promise<Result> {
  if (route === "listMembers") return world.members();
  if (route === "listInvites") return { ok: true, value: { invites: [] } };
  if (route === "listPastMembers") return world.past();
  if (route === "eraseMember") return world.erase(input as Input);
  if (route === "getBusinessSplit") {
    return { ok: true, value: { split: { businessId: A, defaultTechPercent: 35 } } };
  }
  if (route === "getCalendar") {
    return {
      ok: true,
      value: { timeZone: "America/Chicago", techs: [], days: [], unassigned: [] },
    };
  }
  if (route === "getBusinessTimeZone") return { ok: true, value: { timeZone: "America/Chicago" } };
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

const settle = async () => {
  for (let i = 0; i < 6; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open() {
  vi.setSystemTime(new Date("2026-12-16T18:00:00Z"));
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
const named = (scope: ParentNode | null | undefined, name: string) =>
  [...(scope?.querySelectorAll("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);

/** The closest part of the page that holds the heading "Past members" and a table. */
const section = () => {
  let part: Element | null | undefined = [...host.querySelectorAll("h1, h2, h3, h4")].find(
    (one) => words(one) === "Past members",
  );
  while (part && !part.querySelector("table")) part = part.parentElement;
  return part ?? undefined;
};
const pastRows = () => [...(section()?.querySelectorAll("tbody tr") ?? [])];
const pastRowOf = (text: string) => pastRows().find((row) => words(row).includes(text));
const teamTable = () => [...host.querySelectorAll("table")].find((t) => !section()?.contains(t));
const confirm = () => document.querySelector<HTMLElement>('[role="alertdialog"]');
const inConfirm = (name: string) => named(confirm(), name);

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function openConfirm(text = "Jordan Hayes") {
  await open();
  await press(named(pastRowOf(text), "Erase data"));
}

beforeEach(() => {
  vi.useFakeTimers();
  api.calls.length = 0;
  api.answer = answer;
  world.members = () => ({ ok: true, value: { members: team() } });
  world.past = () => ({ ok: true, value: { pastMembers: [jordan()] } });
  world.erase = () => erased();
  auth.businesses = { [A]: ERASER };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("past members section", () => {
  it('Given the owner\'s actions for Key Pro hold team.erase and Jordan left, when the Team page shows, then a "Past members" section shows under the team with "People who left the business on their own. Their past jobs and money stay."', async () => {
    await open();

    const past = section();
    const table = teamTable();

    expect(callsOf("listPastMembers")).toEqual([{ query: { businessId: A } }]);
    expect(past).toBeDefined();
    expect(words(past)).toContain(
      "People who left the business on their own. Their past jobs and money stay.",
    );
    expect(table).toBeDefined();
    expect(
      table && past ? table.compareDocumentPosition(past) & Node.DOCUMENT_POSITION_FOLLOWING : 0,
    ).toBeTruthy();
  });

  it('Given Jordan left on Dec 3 holding 38 jobs, when his row shows, then it reads "Jordan Hayes", his phone, "Left on their own, Dec 3", "38 jobs" and an "Erase data" button', async () => {
    await open();

    const row = pastRowOf("Jordan Hayes");

    expect(words(row)).toContain("347-555-0188");
    expect(words(row)).toContain("Left on their own, Dec 3");
    expect(words(row)).toContain("38 jobs");
    expect(named(row, "Erase data")).toBeDefined();
  });

  it("Given a past member with no name, when the row shows, then the phone shows once in the name's place", async () => {
    world.past = () => ({ ok: true, value: { pastMembers: [jordan({ name: null })] } });
    await open();

    const row = pastRowOf("347-555-0188");

    expect(row).toBeDefined();
    expect(words(row).split("347-555-0188")).toHaveLength(2);
  });

  it('Given a past member erased on Nov 1 holding 9 jobs, when the row shows, then it reads "Removed person", no phone, "9 jobs · erased Nov 1" and no button', async () => {
    world.past = () => ({
      ok: true,
      value: {
        pastMembers: [
          jordan({
            userId: SAM,
            name: null,
            phone: null,
            jobs: 9,
            leftAt: "2026-10-20T18:00:00.000Z",
            erasedAt: "2026-11-01T18:00:00.000Z",
          }),
        ],
      },
    });
    await open();

    const row = pastRowOf("Removed person");

    expect(row).toBeDefined();
    expect(words(row)).not.toMatch(/\(\d{3}\) \d{3}-\d{4}/);
    expect(words(row)).toContain("9 jobs · erased Nov 1");
    // Said once (B348): no "Erased" in the last column.
    expect(words(row)).not.toContain("Erased");
    expect(row?.querySelector("button")).toBeNull();
  });

  it("Given the past members list is empty, when the Team page shows, then no Past members section shows", async () => {
    world.past = () => ({ ok: true, value: { pastMembers: [] } });
    await open();

    expect(callsOf("listPastMembers")).toHaveLength(1);
    expect(shown()).toContain("Avi Cohen");
    expect(section()).toBeUndefined();
    expect(shown()).not.toContain("Past members");
  });

  it("Given the owner's actions for Key Pro hold team.manage but not team.erase, when the Team page shows, then no past members read is sent and no section shows", async () => {
    auth.businesses = { [A]: OWNER };

    await open();

    expect(shown()).toContain("Avi Cohen");
    expect(callsOf("listPastMembers")).toEqual([]);
    expect(section()).toBeUndefined();
  });

  it("Given the past members read fails, when the Team page shows, then the page's error shows with Try again, as a team read failure", async () => {
    world.past = () => failed("internal_error", 500);
    await open();
    const tryAgain = named(host, "Try again");
    const namesOnError = shown().includes("Avi Cohen");
    world.past = () => ({ ok: true, value: { pastMembers: [jordan()] } });

    await press(tryAgain);

    expect(tryAgain).toBeDefined();
    expect(namesOnError).toBe(false);
    expect(callsOf("listPastMembers")).toHaveLength(2);
    expect(pastRowOf("Jordan Hayes")).toBeDefined();
  });

  it("Given the past members read answers 403 or 404, when it lands, then the team is hidden until Try again", async () => {
    world.past = () => failed("permission_denied", 403);
    await open();
    const after403 = shown();
    act(() => root.unmount());
    root = createRoot(host);
    world.past = () => failed("not_found", 404);
    await open();
    const after404 = shown();
    world.past = () => ({ ok: true, value: { pastMembers: [jordan()] } });

    await press(named(host, "Try again"));

    for (const seen of [after403, after404]) {
      for (const old of ["Avi Cohen", "Dani Levi", "Jordan Hayes", "347-555-0188"]) {
        expect(seen).not.toContain(old);
      }
    }
    expect(shown()).toContain("Avi Cohen");
    expect(pastRowOf("Jordan Hayes")).toBeDefined();
  });
});

describe("past members erase confirm", () => {
  it('Given Jordan\'s row, when the owner presses Erase data, then the "Erase Jordan\'s data?" confirm shows "Erases Jordan\'s data in your business", Keep data and Erase for good, and nothing is sent', async () => {
    await openConfirm();

    const box = words(confirm());

    expect(box).toContain("Erase Jordan's data?");
    expect(box).toContain("Erases Jordan's data in your business");
    expect(inConfirm("Keep data")).toBeDefined();
    expect(inConfirm("Erase for good")).toBeDefined();
    expect(callsOf("eraseMember")).toHaveLength(0);
  });

  it("Given a nameless past member, when the owner presses Erase data, then the confirm names the phone", async () => {
    world.past = () => ({ ok: true, value: { pastMembers: [jordan({ name: null })] } });

    await openConfirm("347-555-0188");

    expect(words(confirm())).toContain("Erase 347-555-0188's data?");
  });

  it("Given the confirm, when the owner presses Keep data, then it closes and nothing is sent", async () => {
    await openConfirm();

    await press(inConfirm("Keep data"));

    expect(confirm()).toBeNull();
    expect(callsOf("eraseMember")).toHaveLength(0);
  });

  it("Given the confirm, when the owner presses Erase for good, then one POST /v1/members/erase is sent with Key Pro's id and Jordan's user id", async () => {
    await openConfirm();

    await press(inConfirm("Erase for good"));

    expect(callsOf("eraseMember")).toEqual([{ body: { businessId: A, userId: JORDAN } }]);
  });

  it("Given Erase for good was pressed, when it is pressed again before the answer, then no second call is sent", async () => {
    const wait = later();
    world.erase = () => wait.promise;
    await openConfirm();
    const erase = inConfirm("Erase for good");

    act(() => erase?.click());
    act(() => erase?.click());
    await settle();

    expect(callsOf("eraseMember")).toHaveLength(1);
  });

  it('Given the erase answers 200, when the team reads again, then the confirm closes and Jordan\'s row shows "Removed person" and when it was erased', async () => {
    await openConfirm();
    const readsBefore = callsOf("listPastMembers").length;
    world.erase = () => {
      world.past = () => ({
        ok: true,
        value: {
          pastMembers: [jordan({ name: null, phone: null, erasedAt: "2026-12-16T18:00:00.000Z" })],
        },
      });
      return erased();
    };

    await press(inConfirm("Erase for good"));

    expect(callsOf("listPastMembers").length).toBeGreaterThan(readsBefore);
    expect(confirm()).toBeNull();
    expect(pastRowOf("Jordan Hayes")).toBeUndefined();
    expect(words(pastRowOf("Removed person"))).toContain("38 jobs · erased Dec 16");
  });
});

describe("past members erase errors", () => {
  async function eraseFails(result: Result) {
    world.erase = () => result;
    await openConfirm();
    await press(inConfirm("Erase for good"));
  }

  it('Given the erase answers 409 member_has_started_job, when the confirm shows it, then it stays open with "Jordan has a job on the way or arrived. Take it back first, then erase."', async () => {
    await eraseFails(failed("member_has_started_job", 409));

    expect(words(confirm())).toContain(
      "Jordan has a job on the way or arrived. Take it back first, then erase.",
    );
  });

  it('Given the erase answers service_unavailable, when the confirm shows it, then it says "Check your connection and try again."', async () => {
    await eraseFails(failed("service_unavailable"));

    expect(words(confirm())).toContain("Check your connection and try again.");
  });

  it('Given the erase answers any other error, when the confirm shows it, then it says "The data wasn\'t erased. Try again."', async () => {
    await eraseFails(failed("internal_error", 500));

    expect(words(confirm())).toContain("The data wasn't erased. Try again.");
  });

  it("Given the erase answers 403 or 404, when it lands, then the confirm closes and the team is hidden until Try again", async () => {
    await eraseFails(failed("permission_denied", 403));
    const after403 = { confirm: confirm(), shown: shown() };
    act(() => root.unmount());
    root = createRoot(host);

    await eraseFails(failed("not_found", 404));

    for (const seen of [after403, { confirm: confirm(), shown: shown() }]) {
      expect(seen.confirm).toBeNull();
      for (const old of ["Avi Cohen", "Dani Levi", "Jordan Hayes", "347-555-0188"]) {
        expect(seen.shown).not.toContain(old);
      }
    }
    await press(named(host, "Try again"));
    expect(pastRowOf("Jordan Hayes")).toBeDefined();
  });

  it("Given the owner closed the confirm before the erase answered, when it answers with an error, then no error shows", async () => {
    const wait = later();
    world.erase = () => wait.promise;
    await openConfirm();
    await press(inConfirm("Erase for good"));
    act(() => {
      confirm()?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    await settle();
    const closed = confirm();

    act(() => wait.settleWith(failed("member_has_started_job", 409)));
    await settle();

    expect(closed).toBeNull();
    expect(confirm()).toBeNull();
    expect(shown()).not.toContain("Take it back first, then erase.");
  });
});

// B320: the open balance on the row. Spec: agent-os/specs/2026-12-21-1427-web-past-member-balance
// (Web: the row's words). Erase stays allowed whatever the balance (issue 552).
describe("past members balance", () => {
  it('Given Jordan owes $416.50, when the row shows, then "Erase data" shows and pressing Erase for good sends one POST /v1/members/erase', async () => {
    world.past = () => ({ ok: true, value: { pastMembers: [jordan({ balanceCents: -41650 })] } });
    await open();
    const row = pastRowOf("Jordan Hayes");
    const eraseData = named(row, "Erase data");

    await press(eraseData);
    await press(inConfirm("Erase for good"));

    expect(words(row)).toContain("38 jobs · owes $416.50");
    expect(eraseData).toBeDefined();
    expect(callsOf("eraseMember")).toEqual([{ body: { businessId: A, userId: JORDAN } }]);
  });
});
