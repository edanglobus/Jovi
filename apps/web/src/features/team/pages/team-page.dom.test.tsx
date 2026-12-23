// Spec: agent-os/specs/2026-12-15-2150-web-team-settings (List, Permissions). The whole page with its
// hooks in happy-dom: what it asks the API and shows as the owner opens it. No network: getApi is a
// fake that answers by route id; the signed in person is a fake. The invite form, its sending and the
// ready state are in ../invite-form.dom.test.tsx, the waiting invites in ../waiting-invites.dom.test.tsx
// (agent-os/specs/2026-12-23-0045-web-invite-form-panel, B479).
// Assumed markup: `TeamPage` from the feature door; the team's table has one `<tbody><tr>` per member,
// the waiting invites are in a table of their own; the header line under the "Team" title; the "Invite
// a tech" button opens the side panel (`role="dialog"`) with labelled fields; loading is the shared
// LoadingState (`data-skeleton`); "Try again" is a button.
import type { PendingInvite, TeamMember } from "@jovi/shared";
import { onlineManager, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearWays, stubWays } from "../../../../test/browser-ways.fake";
import { TeamPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
/** A tech's business that sorts before A by id. */
const TECH_FIRST = "0193b6a0-7c00-7000-8000-000000000001";
const OWNER = ["team.manage", "business.manage", "job.view_all"] as const;
const TOKEN = "k7Qx9-invite-token";
const LINK = `https://app.example.com/join#t=${TOKEN}`;

type Input = {
  query?: { businessId: string };
  params?: { businessId: string };
  body?: Record<string, unknown>;
};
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

let next = 0;
const id = () => {
  next += 1;
  return `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`;
};

const member = (parts: Partial<TeamMember> = {}): TeamMember => ({
  userId: id(),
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
  ...parts,
});

const owner = () =>
  member({
    name: "Avi Cohen",
    phone: "+17185550100",
    roleKey: "owner",
    roleName: "Owner",
    manages: true,
    takesJobs: false,
    techPercent: null,
    percentInUse: 35,
  });

const invite = (parts: Partial<PendingInvite> = {}): PendingInvite => ({
  id: id(),
  name: "Rosa Lima",
  phone: "+19295550144",
  email: null,
  channel: null,
  techPercent: 35,
  // Midday UTC: Dec 15 in every US time zone.
  sentAt: "2026-12-15T18:00:00.000Z",
  expiresAt: "2026-12-22T18:00:00.000Z",
  expired: false,
  ...parts,
});

/** The design's team: the owner, two active techs, one disabled tech, two pending invites. */
const fullTeam = () => [
  owner(),
  member({ name: "Mike Ortiz", phone: "+13475550177", techPercent: null, percentInUse: 35 }),
  member({ name: "Dani Levi", phone: "+13475550101" }),
  member({ name: "Sam Hill", phone: "+13475550102", active: false, takesJobs: false }),
];
const twoInvites = () => [
  invite({ name: "Rosa Lima" }),
  invite({ name: "Lee Park", phone: "+19295550155", expired: true }),
];

const failed = (code: string, status?: number): Result => ({
  ok: false,
  ...(status === undefined ? {} : { status }),
  error: { code, message: code },
});

/** What the fake API answers. Tests change these before or between presses. */
const world = {
  members: (): Result | Promise<Result> => ({ ok: true, value: { members: fullTeam() } }),
  invites: (): Result | Promise<Result> => ({ ok: true, value: { invites: twoInvites() } }),
  send: (_input: Input): Result | Promise<Result> => ({
    ok: true,
    value: {
      invite: {
        id: id(),
        businessId: A,
        phone: "+19295550133",
        email: null,
        channel: "text",
        name: "Carlos Ruiz",
        techPercent: 40,
        expiresAt: "2026-12-22T18:00:00.000Z",
      },
      token: TOKEN,
      link: LINK,
    },
  }),
};

function answer(route: string, input: unknown): Result | Promise<Result> {
  if (route === "listMembers") return world.members();
  if (route === "listInvites") return world.invites();
  if (route === "createInvite") return world.send(input as Input);
  if (route === "getBusinessSplit") {
    return { ok: true, value: { split: { businessId: A, defaultTechPercent: 35 } } };
  }
  return failed("not_found", 404);
}

let host: HTMLElement;
let root: Root;

const settle = async () => {
  // Two frames after a panel closes Base UI takes it away: 50 ms and a little more.
  for (let i = 0; i < 12; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

const NOW = "2026-12-16T18:00:00Z";

async function open() {
  vi.setSystemTime(new Date(NOW));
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
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const named = (scope: ParentNode | null, name: string) =>
  [...(scope?.querySelectorAll("button") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  );
const button = (name: string) => named(document, name);
const inDialog = (name: string) => named(dialog(), name);
const tables = () => [...host.querySelectorAll("table")];
/** The team's rows: the table that has the owner or a tech in it, never the waiting invites. */
const rows = () => [
  ...(tables()
    .find((one) => /Technician|Owner/.test(words(one.querySelector("tbody"))))
    ?.querySelectorAll<HTMLTableRowElement>("tbody tr") ?? []),
];
const rowOf = (text: string) => rows().find((row) => words(row).includes(text));
const loading = () => host.querySelector("[data-skeleton]") !== null;
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);

/** The field whose label starts with `label` inside the dialog. */
function field(label: string): HTMLInputElement {
  const found = [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith(label),
  );
  const input =
    found?.querySelector("input") ??
    (found?.htmlFor ? document.getElementById(found.htmlFor) : null);
  if (!(input instanceof HTMLInputElement)) throw new Error(`no field ${label}`);
  return input;
}

function type(input: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(input, text);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function fill() {
  await press(button("Invite a tech"));
  type(field("Mobile phone"), "(929) 555-0133");
  type(field("Name"), "Carlos Ruiz");
  await settle();
}

const sendButton = () => inDialog("Open Messages");

function goOffline() {
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => false });
  act(() => {
    window.dispatchEvent(new Event("offline"));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  api.calls.length = 0;
  api.answer = answer;
  world.members = () => ({ ok: true, value: { members: fullTeam() } });
  world.invites = () => ({ ok: true, value: { invites: twoInvites() } });
  world.send = (input) => ({
    ok: true,
    value: {
      invite: {
        id: id(),
        businessId: input.body?.businessId,
        phone: "+19295550133",
        email: null,
        channel: "text",
        name: "Carlos Ruiz",
        techPercent: 40,
        expiresAt: "2026-12-22T18:00:00.000Z",
      },
      token: TOKEN,
      link: LINK,
    },
  });
  stubWays();
  // Two businesses giving `team.manage`; the page shows the first by id (A).
  auth.businesses = { [B]: OWNER, [A]: OWNER };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearWays();
  Object.defineProperty(navigator, "onLine", { configurable: true, get: () => true });
  // TanStack Query's onlineManager keeps the last event after unmount: the browser is back.
  onlineManager.setOnline(true);
  vi.useRealTimers();
});

describe("team page list", () => {
  it("Given an owner of a business with `team.manage`, when the Team page opens, then members and invites of that business are each asked once", async () => {
    await open();

    expect(callsOf("listMembers")).toEqual([{ query: { businessId: A } }]);
    expect(callsOf("listInvites")).toEqual([{ query: { businessId: A } }]);
  });

  it('Given an owner, two active techs, one disabled tech and two pending invites, when the page shows, then the rows are the members in API order, the invites are in a table of their own above, and the header reads "4 people · 2 invites pending"', async () => {
    await open();

    const names = rows().map((row) => words(row.querySelector("td")));

    expect(names.map((cell) => cell.split(" (")[0])).toEqual([
      "Avi Cohen",
      "Mike Ortiz",
      "Dani Levi",
      "Sam Hill",
    ]);
    expect(tables()).toHaveLength(2);
    expect(words(tables()[0])).toMatch(/Rosa Lima.*Lee Park/);
    expect(shown()).toContain("4 people · 2 invites pending");
  });

  it('Given a member, when the row shows, then it reads the name with the phone as "(347) 555-0101" under it, the role name, Takes jobs "Yes" or "No", and the status pill Active or Disabled', async () => {
    await open();

    const dani = words(rowOf("Dani Levi"));
    const sam = words(rowOf("Sam Hill"));

    expect(dani.indexOf("Dani Levi")).toBeLessThan(dani.indexOf("(347) 555-0101"));
    expect(dani).toContain("Technician");
    expect(dani).toContain("Yes");
    expect(dani).toContain("Active");
    expect(sam).toContain("No");
    expect(sam).toContain("Disabled");
    expect(sam).not.toContain("Active");
  });

  it("Given a member with no name, when the row shows, then the phone stands in the name's place", async () => {
    world.members = () => ({
      ok: true,
      value: { members: [owner(), member({ name: null, phone: "+13475550109" })] },
    });

    await open();

    expect(words(rows()[1]?.querySelector("td")).startsWith("(347) 555-0109")).toBe(true);
  });

  it('Given a tech at 40%, when the row shows, then Tech share reads "40%"; given a tech who follows a 35% default, then it reads "35% · default"; given a member who manages the business, then it reads "—"', async () => {
    await open();

    expect(words(rowOf("Dani Levi"))).toContain("40%");
    expect(words(rowOf("Mike Ortiz"))).toContain("35% · default");
    expect(words(rowOf("Avi Cohen"))).toContain("—");
    expect(words(rowOf("Avi Cohen"))).not.toContain("%");
  });

  it("Given the members or invites are loading, fail, or the browser is offline, when the page shows, then the loading, error with Try again, or offline state shows, and Try again asks both again", async () => {
    world.invites = () => new Promise(() => undefined);
    await open();
    const whileLoading = loading();
    const namesWhileLoading = shown().includes("Avi Cohen");
    act(() => root.unmount());
    root = createRoot(host);

    world.invites = () => ({ ok: true, value: { invites: twoInvites() } });
    world.members = () => failed("internal", 500);
    api.calls.length = 0;
    await open();
    const tryAgain = button("Try again");
    world.members = () => ({ ok: true, value: { members: fullTeam() } });
    await press(tryAgain);
    const membersAsked = callsOf("listMembers").length;
    const invitesAsked = callsOf("listInvites").length;
    const afterRetry = shown();

    goOffline();
    await settle();

    expect(whileLoading).toBe(true);
    expect(namesWhileLoading).toBe(false);
    expect(tryAgain).toBeDefined();
    expect(membersAsked).toBe(2);
    expect(invitesAsked).toBe(2);
    expect(afterRetry).toContain("Avi Cohen");
    expect(shown()).toContain("You're offline");
  });

  it("Given a business with only the owner and no invite, when the page shows, then the owner's row shows and a line invites the owner to add their first tech", async () => {
    world.members = () => ({ ok: true, value: { members: [owner()] } });
    world.invites = () => ({ ok: true, value: { invites: [] } });

    await open();

    expect(rows()).toHaveLength(1);
    expect(words(rows()[0])).toContain("Avi Cohen");
    expect(shown()).toMatch(/first tech/i);
  });
});

describe("team page permissions", () => {
  it("Given a person with no business that grants `team.manage`, when they open `/team`, then nothing is asked and the page reads that the owner manages the team", async () => {
    auth.businesses = { [A]: ["job.accept", "job.close"], [B]: ["job.view_all"] };

    await open();

    expect(api.calls).toEqual([]);
    expect(shown()).toMatch(/owner manages (the|your) team/i);
    expect(button("Invite a tech")).toBeUndefined();
  });

  it("Given the owner of A and a tech of B, when the Team page opens, then every call carries A's id and nothing of B is asked", async () => {
    auth.businesses = { [TECH_FIRST]: ["job.accept", "job.close"], [A]: OWNER };
    await open();
    await fill();

    await press(sendButton());

    // The person's own businesses, for the name in the message, are of no one business (B479).
    const calls = api.calls.filter((call) => call.route !== "listMyBusinesses");
    const ids = calls.map(
      (call) =>
        (call.input as Input).query?.businessId ??
        (call.input as Input).params?.businessId ??
        (call.input as Input).body?.businessId,
    );
    expect(callsOf("listMembers").length).toBeGreaterThan(0);
    expect(callsOf("createInvite")).toHaveLength(1);
    expect(ids.every((one) => one === A)).toBe(true);
  });

  it("Given any team call answers 403 or 404, when it lands, then no member names or phones of an old answer stay on screen", async () => {
    await open();
    const before = shown().includes("Dani Levi");
    world.members = () => failed("forbidden", 403);
    world.invites = () => failed("not_found", 404);
    await fill();

    await press(sendButton());

    expect(before).toBe(true);
    expect(callsOf("listMembers").length).toBeGreaterThan(1);
    for (const old of ["Avi Cohen", "Dani Levi", "(347) 555-0101", "Rosa Lima", "(929) 555-0144"]) {
      expect(shown()).not.toContain(old);
    }
  });

  it("Given any team call answers 403 or 404, when the invite itself lands with 403, then no member names or phones of an old answer stay on screen", async () => {
    world.send = () => failed("forbidden", 403);
    await open();
    const before = shown().includes("Dani Levi");
    await fill();

    await press(sendButton());

    expect(before).toBe(true);
    for (const old of ["Avi Cohen", "Dani Levi", "(347) 555-0101", "Rosa Lima", "(929) 555-0144"]) {
      expect(shown()).not.toContain(old);
    }
  });
});
