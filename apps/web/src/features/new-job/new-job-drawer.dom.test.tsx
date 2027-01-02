// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (Opening, F1, Address, When, Who gets
// it, States, Permissions). Design: jobs-new-job-drawer.png (212:10536, 2026-12-18),
// design/web/04-new-job (address list). The shell with its New job button and the drawer with
// its hooks, in happy-dom. No network: getApi is a fake that answers by route id.
// Assumed markup: the sidebar's `<button>` "New job"; the drawer is the shared Drawer
// (`role="dialog"` on `document.body`); each field's wrapper carries
// `data-field` in screen order; inputs carry `name` (customerName, phone, customerEmail,
// address, price, day, time, customFields.<key>); job types, When, Who gets it and lead sources are
// `role="radio"`; price, length, apt, email, source and urgent need the open part (B380);
// a field's problem
// is `[data-error="<path>"]`; a suggestion is a `<button data-place="<placeId>">`.
import { type CustomerLookup, isUuidV7, type JobType } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { board } from "../../../test/board.fake";
import { pickDay as pickADay, pickTime } from "../../../test/pick-time.fake";
import { AppShell } from "../shell";
import { loadNewJob } from "./index";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const DRAIN = "0193b6a0-7c00-7000-8000-0000000000e2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a2";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a3";
const freeTech = (id: string, name: string) => ({
  id,
  name,
  phone: null,
  available: true,
  now: null,
  freeUntil: null,
});

type Result =
  | { ok: true; value: unknown }
  | { ok: false; status?: number; error: { code: string; message: string; details?: unknown } };
type Input = {
  params?: { jobId: string };
  query?: Record<string, unknown>;
  body?: Record<string, unknown>;
};

const api = vi.hoisted(() => ({
  calls: [] as { route: string; input: unknown }[],
  answer: (_route: string, _input: unknown): unknown => undefined,
}));
vi.mock("../../api", () => ({
  getApi: () => ({
    call: async (route: { id: string }, input: unknown) => {
      api.calls.push({ route: route.id, input });
      return api.answer(route.id, input);
    },
  }),
}));
const auth = vi.hoisted(() => ({ userId: "user-a" as string | null }));
vi.mock("../auth", () => ({ useBusinesses: () => ({}), useUserId: () => auth.userId }));

const acType: JobType = {
  id: AC,
  key: "ac_service",
  name: "AC service call",
  icon: "fan",
  durationMinutes: 60,
  priceMinCents: 9500,
  priceMaxCents: 18500,
  fields: [{ key: "unit", label: "Make, model, year", type: "text", required: true }],
};
const drainType: JobType = {
  ...acType,
  id: DRAIN,
  key: "drain",
  name: "Drain cleaning",
  fields: [],
};

const maria: CustomerLookup = {
  id: "0193b6a0-7c00-7000-8000-0000000000d1",
  businessId: A,
  phone: "+17185550142",
  name: "Maria Lopez",
  pastJobCount: 3,
  lastAddress: "412 7th Ave, Brooklyn 11215, Apt 4B",
  email: null,
  company: null,
  properties: [],
  lastJobAmountCents: 18000,
};

const failed = (code: string, details?: unknown): Result => ({
  ok: false,
  error: { code, message: code, ...(details === undefined ? {} : { details }) },
});

/** What the fake API answers. Tests change these before pressing. */
const world = {
  jobTypes: (): Result | Promise<Result> => ({
    ok: true,
    value: { jobTypes: [acType, drainType] },
  }),
  lookup: (): Result => ({ ok: true, value: { customer: null } }),
  suggest: (): Result => ({
    ok: true,
    value: {
      suggestions: [
        { placeId: "place_1", mainText: "5200 McKinney Ave", secondaryText: "Dallas, TX 75205" },
        {
          placeId: "place_2",
          mainText: "5200 McKinney Ave, Ste 210",
          secondaryText: "Dallas, TX 75205",
        },
      ],
    },
  }),
  create: (): Result => ({ ok: true, value: { job: {}, customer: null } }),
  offers: (): Result => ({ ok: true, value: { job: {}, offers: [{}] } }),
  // B187: the business default for the Who gets it line.
  split: (): Result | Promise<Result> => ({
    ok: true,
    value: { split: { businessId: A, defaultTechPercent: 35 } },
  }),
};

function answer(route: string, _input: unknown): Result | Promise<Result> {
  if (route === "listJobTypes") return world.jobTypes();
  if (route === "lookupCustomer") return world.lookup();
  if (route === "suggestAddresses") return world.suggest();
  if (route === "createJob") return world.create();
  if (route === "sendOffers") return world.offers();
  if (route === "getBusinessSplit") return world.split();
  if (route === "getBoard") {
    return {
      ok: true,
      value: board({ techs: [freeTech(DANI, "Dani Reyes"), freeTech(MIKE, "Mike Tan")] }),
    };
  }
  if (route === "getCalendar") {
    return {
      ok: true,
      value: { timeZone: "America/Chicago", from: "2026-12-18", days: 1, techs: [], jobs: [] },
    };
  }
  return failed("not_found");
}

const OWNER = {
  [A]: ["job.create", "job.assign", "job.accept", "job.view_all", "customer.view"],
} as const;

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

function render(businesses: Record<string, readonly string[]> = OWNER) {
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <AppShell pathname="/" businesses={businesses as never}>
          <p>page</p>
        </AppShell>
      </QueryClientProvider>,
    ),
  );
}

const clean = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const drawer = () => document.querySelector<HTMLElement>('[role="dialog"]');
const buttonIn = (scope: Element | null, name: string) =>
  [...(scope?.querySelectorAll<HTMLButtonElement>("button") ?? [])].find(
    (one) => clean(one) === name || one.getAttribute("aria-label") === name,
  );
const input = (name: string) =>
  drawer()?.querySelector<HTMLInputElement | HTMLSelectElement>(`[name="${name}"]`) ?? null;
const errorOf = (path: string) => clean(drawer()?.querySelector(`[data-error="${path}"]`));
const asked = (route: string) => api.calls.filter((one) => one.route === route);
const bodyOf = (route: string, index = 0) =>
  (asked(route)[index]?.input as Input | undefined)?.body;

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

/** Opens "Email, source and tax" when it is closed. */
async function openMore() {
  const link =
    buttonIn(drawer(), "Add email, source or tax") ??
    buttonIn(drawer(), "Show email, source and tax");
  if (link) await press(link);
}

const IN_OPEN_PART = ["price", "aptNote", "customerEmail", "durationMinutes"];

async function type(name: string, value: string) {
  if (IN_OPEN_PART.includes(name) && !input(name)) await openMore();
  const field = input(name);
  if (!field) throw new Error(`no field ${name}`);
  if (name === "day") return pickADay(field, value, press);
  if (name === "time") return pickTime(field, value, settle);
  const proto = Object.getPrototypeOf(field);
  const setValue = Object.getOwnPropertyDescriptor(proto, "value")?.set;
  act(() => {
    setValue?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

const chipsIn = (field: string) => [
  ...(drawer()?.querySelectorAll<HTMLElement>(
    `[data-field="${field}"] :is([role="radio"], [role="checkbox"])`,
  ) ?? []),
];
const nameOfChip = (one: HTMLElement) =>
  clean(one.querySelector("[data-pick]") ?? one.closest("label") ?? one);
const chipIn = (field: string, label: string) =>
  chipsIn(field).find((one) => nameOfChip(one) === label);
const isPicked = (one: HTMLElement | undefined) => one?.getAttribute("aria-checked") === "true";

const TYPE_NAMES: Record<string, string> = {
  [AC]: "AC service call",
  [DRAIN]: "Drain cleaning",
  "0193b6a0-7c00-7000-8000-0000000000e4": "Water heater repair",
  "0193b6a0-7c00-7000-8000-0000000000e5": "Riser",
};

/** Presses a job type's chip. */
async function choose(field: "jobTypeId", id: string) {
  await press(chipIn(field, TYPE_NAMES[id] ?? ""));
}

const who = (label: string) => chipIn("who", label);
const optionNames = () => chipsIn("jobTypeId").map(nameOfChip);
const MAIN = /^(Send to (\d+ )?free techs?|Create job|Create anyway|Next: .+)$/;
const mainButton = () =>
  [...(drawer()?.querySelectorAll("button") ?? [])].find((one) => MAIN.test(clean(one)));

async function pickDay(day: string, time: string) {
  await press(chipIn("when", "Pick a day"));
  await type("day", day);
  await type("time", time);
}

async function openDrawer(businesses?: Record<string, readonly string[]>) {
  render(businesses);
  await press(buttonIn(host, "New job"));
}

/** A whole job: known phone, address, AC with its field. */
async function fillJob() {
  await type("phone", "718-555-0142");
  await type("address", "412 7th Ave");
  await choose("jobTypeId", AC);
  await type("customFields.unit", "Honda Civic 2019");
}

// The form is a file of its own; the shell has asked for it by the time a person presses.
beforeAll(loadNewJob);

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(new Date("2026-12-18T15:00:00Z"));
  api.calls = [];
  api.answer = answer;
  world.jobTypes = () => ({ ok: true, value: { jobTypes: [acType, drainType] } });
  world.lookup = () => ({ ok: true, value: { customer: null } });
  world.create = () => ({ ok: true, value: { job: {}, customer: null } });
  world.offers = () => ({ ok: true, value: { job: {}, offers: [{}] } });
  world.split = () => ({ ok: true, value: { split: { businessId: A, defaultTechPercent: 35 } } });
  sessionStorage.clear();
  auth.userId = "user-a";
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("Opening", () => {
  it("Given someone with job.create in a business, when an owner page shows, then the sidebar has a New job button; without job.create anywhere it has none", () => {
    render();
    const withCreate = buttonIn(host, "New job");
    render({ [A]: ["job.view_all"] });

    expect(withCreate).toBeDefined();
    expect(buttonIn(host, "New job")).toBeUndefined();
  });

  it("Given the New job button, when it is pressed, then the drawer opens with the rows, then Cancel and the main button", async () => {
    await openDrawer();

    const fields = [...(drawer()?.querySelectorAll("[data-field]") ?? [])].map((one) =>
      one.getAttribute("data-field"),
    );
    expect(clean(drawer()?.querySelector("h2"))).toBe("New job");
    expect(fields).toEqual([
      "phone",
      "customerName",
      "address",
      "jobTypeId",
      "when",
      "who",
      "quotedPriceCents",
      "notes",
    ]);
    for (const word of ["Name", "Phone", "Address", "Job type", "When", "Who gets it"]) {
      expect(clean(drawer())).toContain(word);
    }
    expect(buttonIn(drawer(), "Cancel")).toBeDefined();
    expect(clean(mainButton())).toBe("Next: who is it?");
  });
});

describe("F1 Create a job", () => {
  it("Given phone, address or job type is empty, when Create job is pressed, then no request is sent and each empty field shows Required", async () => {
    await openDrawer();

    await press(mainButton());

    expect(asked("createJob")).toHaveLength(0);
    expect(errorOf("phone")).toBe("Required");
    expect(errorOf("address")).toBe("Required");
    expect(errorOf("jobTypeId")).toBe("Required");
  });

  it("Given the API refuses a field (400 validation_failed), when the answer comes back, then its message shows under that field", async () => {
    world.create = () =>
      failed("validation_failed", [{ path: "address", message: "Address too long" }]);
    await openDrawer();
    await fillJob();

    await press(mainButton());

    expect(errorOf("address")).toBe("Address too long");
    expect(drawer()).not.toBeNull();
  });

  it("Given the phone of a known customer, when it is typed in full, then name and last address fill in, the past jobs show and the address reads Same as last time", async () => {
    world.lookup = () => ({ ok: true, value: { customer: maria } });
    await openDrawer();

    await type("phone", "7185550142");

    expect((input("customerName") as HTMLInputElement).value).toBe("Maria Lopez");
    expect((input("address") as HTMLInputElement).value).toBe(maria.lastAddress);
    expect(clean(drawer())).toContain("3 past jobs, last $180.00");
    expect(clean(drawer())).toContain("Same as last time");
    expect(bodyOf("lookupCustomer")).toEqual({ businessId: A, phone: "+17185550142" });
  });

  it("Given 718-555-0142, when it is sent, then it goes as +17185550142", async () => {
    await openDrawer();
    await fillJob();

    await press(mainButton());

    expect(bodyOf("createJob")).toMatchObject({ phone: "+17185550142", businessId: A });
  });

  it("Given an email is typed, when the job is sent, then it goes as customerEmail", async () => {
    await openDrawer();
    await fillJob();

    await type("customerEmail", "maria@example.com");
    await press(mainButton());

    expect(bodyOf("createJob")).toMatchObject({ customerEmail: "maria@example.com" });
  });

  it("Given the phone already has an open job (409 open_job_exists), when Create job is pressed, then a warning shows and Create anyway sends again with allowOpenJob and the same job id", async () => {
    let first = true;
    world.create = () => {
      if (!first) return { ok: true, value: { job: {}, customer: null } };
      first = false;
      return failed("open_job_exists");
    };
    await openDrawer();
    await fillJob();

    await press(mainButton());
    const warned = clean(drawer());
    await press(buttonIn(drawer(), "Create anyway"));

    expect(warned).toContain("already has an open job");
    expect(bodyOf("createJob", 1)).toMatchObject({
      id: bodyOf("createJob", 0)?.id,
      allowOpenJob: true,
    });
  });

  it("Given the open job warning, when the phone is changed, then the warning goes and Create job sends without allowOpenJob", async () => {
    let first = true;
    world.create = () => {
      if (!first) return { ok: true, value: { job: {}, customer: null } };
      first = false;
      return failed("open_job_exists");
    };
    await openDrawer();
    await fillJob();
    await press(mainButton());

    await type("phone", "718-555-0199");
    await press(mainButton());

    expect(bodyOf("createJob", 1)).toMatchObject({ phone: "+17185550199", allowOpenJob: false });
  });

  it("Given the job was created but no tech can take it, when the drawer is closed with its X, then the lists are asked again and the next drawer starts empty", async () => {
    world.offers = () => failed("no_techs");
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await openDrawer();
    await fillJob();
    await press(mainButton());

    await press(buttonIn(drawer(), "Close"));
    await press(buttonIn(host, "New job"));

    expect(invalidate).toHaveBeenCalled();
    expect((input("phone") as HTMLInputElement).value).toBe("");
  });

  it("Given job types loaded, when a type is picked, then its custom fields show; a required one left empty blocks sending", async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");

    await choose("jobTypeId", AC);
    await press(mainButton());

    expect(clean(drawer())).toContain("Make, model, year");
    expect(errorOf("customFields.unit")).toBe("Required");
    expect(asked("createJob")).toHaveLength(0);
  });

  it("Given a type with a price range, when it is picked, then Usually $95 to $185 shows under Price and $150 is sent as 15000 cents", async () => {
    await openDrawer();
    await fillJob();
    await openMore();
    const range = clean(drawer()?.querySelector('[data-field="quotedPriceCents"]'));

    await type("price", "$150");
    await press(mainButton());

    expect(range).toContain("Usually $95 to $185");
    expect(clean(drawer())).not.toContain("Enter an amount");
    expect(bodyOf("createJob")).toMatchObject({ quotedPriceCents: 15000 });
  });

  it("Given a price that is not money, when Create job is pressed, then Enter an amount like 150 or 150.50. shows", async () => {
    await openDrawer();
    await fillJob();

    await type("price", "abc");
    await press(mainButton());

    expect(errorOf("quotedPriceCents")).toBe("Enter an amount like 150 or 150.50.");
    expect(asked("createJob")).toHaveLength(0);
  });

  it("Given a typed draft, when the drawer is closed with Cancel and opened again, or the page reloads in the same tab, then the draft shows as it was", async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");

    await press(buttonIn(drawer(), "Cancel"));
    const closed = drawer();
    await press(buttonIn(host, "New job"));
    const reopened = (input("address") as HTMLInputElement).value;
    act(() => root.unmount());
    root = createRoot(host);
    await openDrawer();

    expect(closed).toBeNull();
    expect(reopened).toBe("412 7th Ave");
    expect((input("phone") as HTMLInputElement).value).toBe("718-555-0142");
  });

  it("Given the job was created and given out, when the answer comes back, then the draft is cleared, the drawer closes and the lists are asked again", async () => {
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await openDrawer();
    await fillJob();

    await press(mainButton());
    const closed = drawer();
    await press(buttonIn(host, "New job"));

    expect(closed).toBeNull();
    expect((input("phone") as HTMLInputElement).value).toBe("");
    expect(invalidate).toHaveBeenCalled();
  });
});

describe("Address (B82, B207)", () => {
  it("Given 3 or more typed characters, when typing pauses, then suggestions show; picking one fills the address and Create job sends its placeId", async () => {
    await openDrawer();
    await type("phone", "7185550142");

    await type("address", "5200 McK");
    await settle();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
    const shown = drawer()?.querySelectorAll("[data-place]").length;
    await press(drawer()?.querySelector<HTMLElement>('[data-place="place_1"]'));
    const filled = (input("address") as HTMLInputElement).value;
    await choose("jobTypeId", DRAIN);
    await press(mainButton());

    expect(shown).toBe(2);
    expect(filled).toBe("5200 McKinney Ave, Dallas, TX 75205");
    expect(bodyOf("createJob")).toMatchObject({ placeId: "place_1" });
  });

  // Spec: agent-os/specs/2027-01-01-2000-better-address-suggestions (Web)
  it("Given suggestions are open, when Escape is pressed, then only they close; the next Escape closes New job", async () => {
    await openDrawer();
    await type("address", "5200 McK");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
    const shown = () => drawer()?.querySelectorAll("[data-place]").length;
    const pressEscape = async () => {
      await act(async () => {
        drawer()
          ?.querySelector('input[name="address"]')
          ?.dispatchEvent(
            new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
          );
      });
      await settle();
    };

    const before = shown();
    await pressEscape();
    const first = shown();
    await pressEscape();

    expect([before, first, drawer()]).toEqual([2, 0, null]);
  });

  it("Given a picked address, when it is typed over, then no placeId is sent", async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await type("address", "5200 McK");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
    await press(drawer()?.querySelector<HTMLElement>('[data-place="place_1"]'));

    await type("address", "5210 McKinney Ave, Dallas, TX 75205");
    await choose("jobTypeId", DRAIN);
    await press(mainButton());

    expect(bodyOf("createJob")).not.toHaveProperty("placeId");
  });

  it("Given the address service is down (503 maps_unavailable), when typing, then no list shows and the typed address can still be sent", async () => {
    world.suggest = () => failed("maps_unavailable");
    await openDrawer();
    await type("phone", "7185550142");

    await type("address", "5200 McKinney");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
    const shown = drawer()?.querySelectorAll("[data-place]").length;
    await choose("jobTypeId", DRAIN);
    await press(mainButton());

    expect(shown).toBe(0);
    expect(bodyOf("createJob")).toMatchObject({ address: "5200 McKinney" });
  });
});

describe("When (B81)", () => {
  it("Given Now (the default), when the job is sent, then no scheduledAt is sent", async () => {
    await openDrawer();
    await fillJob();

    await press(mainButton());

    expect(bodyOf("createJob")).not.toHaveProperty("scheduledAt");
  });

  it("Given Pick a day and a business in America/Chicago, when 2026-12-19 14:00 is picked, then scheduledAt is 2026-12-19T20:00:00.000Z", async () => {
    await openDrawer();
    await fillJob();

    await pickDay("2026-12-19", "14:00");
    await press(mainButton());

    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-19T20:00:00.000Z" });
  });

  it("Given a picked time in the past, when Create job is pressed, then no request is sent and Pick a time later than now shows", async () => {
    await openDrawer();
    await fillJob();

    await pickDay("2026-12-18", "09:15");
    vi.setSystemTime(new Date("2026-12-18T15:30:00Z"));
    await press(mainButton());

    expect(asked("createJob")).toHaveLength(0);
    expect(errorOf("scheduledAt")).toBe("Pick a time later than now");
  });
});

describe("Who gets it (B79)", () => {
  it("Given job.assign, when the drawer opens, then Who gets it shows Everyone free (chosen) and Decide later", async () => {
    await openDrawer();

    const shown = clean(drawer()?.querySelector('[data-field="who"]'));
    expect(shown).toContain("Everyone free");
    expect(shown).toContain("Decide later");
    expect(shown).not.toContain("I'll take it");
    expect(isPicked(who("Everyone free"))).toBe(true);
    expect(isPicked(who("Decide later"))).toBe(false);
  });

  it("Given Everyone free, when the main button is pressed, then the job is created and then offered to the free techs", async () => {
    await openDrawer();
    await fillJob();

    await press(mainButton());

    expect(api.calls.map((one) => one.route)).toContain("sendOffers");
    expect(bodyOf("sendOffers")).toMatchObject({ businessId: A });
    expect([...((bodyOf("sendOffers")?.techIds as string[]) ?? [])].sort()).toEqual([MIKE, DANI]);
  });

  it("Given no tech can take it (409 no_techs), when the offer answer comes back, then the note shows with Done, and no second job is made", async () => {
    world.offers = () => failed("no_techs");
    await openDrawer();
    await fillJob();

    await press(mainButton());
    const note = clean(drawer());
    await press(buttonIn(drawer(), "Done"));

    expect(note).toContain("The job was created, but no tech is available to take it now.");
    expect(drawer()).toBeNull();
    expect(asked("createJob")).toHaveLength(1);
  });

  it("Given the offer did not reach the API, when Try again is pressed, then only the offer is sent again", async () => {
    let first = true;
    world.offers = () => {
      if (!first) return { ok: true, value: { job: {}, offers: [{}] } };
      first = false;
      return failed("service_unavailable");
    };
    await openDrawer();
    await fillJob();

    await press(mainButton());
    await press(buttonIn(drawer(), "Try again"));

    expect(asked("createJob")).toHaveLength(1);
    expect(asked("sendOffers")).toHaveLength(2);
    expect(drawer()).toBeNull();
  });

  it("Given Decide later, when Create job is pressed, then only createJob is sent", async () => {
    await openDrawer();
    await fillJob();

    await press(who("Decide later"));
    await press(mainButton());

    expect(asked("createJob")).toHaveLength(1);
    expect(asked("sendOffers")).toHaveLength(0);
    expect(drawer()).toBeNull();
  });
});

// Spec: agent-os/specs/2026-12-19-0335-job-percent-screens (B187). The line is read only, from
// getBusinessSplit, in the open part (B380).
describe("Tech share line (B187)", () => {
  const OWNER_WITH_TEAM = { [A]: [...OWNER[A], "team.manage"] } as const;
  const LINE = "Tech share 35% (business default)";

  it('Given a business default of 35%, when the owner opens the part, then it reads "Tech share 35% (business default)"', async () => {
    await openDrawer(OWNER_WITH_TEAM);

    await openMore();

    expect(clean(drawer())).toContain(LINE);
    expect(
      (asked("getBusinessSplit")[0]?.input as { params?: unknown } | undefined)?.params,
    ).toEqual({
      businessId: A,
    });
  });

  it.each([
    ["loading", (): Promise<Result> => new Promise<Result>(() => undefined)],
    ["failed", (): Result => failed("service_unavailable")],
  ])(
    "Given the default read is loading or failed (%s), when the part shows, then there is no tech share line and the form still works",
    async (_, split) => {
      world.split = split;
      await openDrawer(OWNER_WITH_TEAM);
      await fillJob();

      await openMore();
      const shown = clean(drawer());
      await press(mainButton());

      expect(shown).toContain("Email, source and tax");
      expect(shown).not.toContain("Tech share");
      expect(asked("createJob")).toHaveLength(1);
    },
  );
});

describe("States", () => {
  it("Given job types are loading, when the drawer shows, then a loading line shows instead of the list and the rest can still be typed", async () => {
    world.jobTypes = () => new Promise<Result>(() => undefined);
    await openDrawer();

    await type("phone", "7185550142");

    expect(drawer()?.querySelector('[data-field="jobTypeId"] [role="status"]')).not.toBeNull();
    expect(chipsIn("jobTypeId")).toHaveLength(0);
    expect((input("phone") as HTMLInputElement).value).toBe("718-555-0142");
  });

  it("Given job types failed, when Try again is pressed, then they are asked again", async () => {
    let first = true;
    world.jobTypes = () => {
      if (!first) return { ok: true, value: { jobTypes: [acType] } };
      first = false;
      return failed("service_unavailable");
    };
    await openDrawer();

    await press(buttonIn(drawer()?.querySelector('[data-field="jobTypeId"]') ?? null, "Try again"));

    expect(optionNames()).toContain("AC service call");
  });

  it("Given sending fails on the network, when Create job is pressed, then the draft stays and the no connection note shows", async () => {
    world.create = () => failed("service_unavailable");
    await openDrawer();
    await fillJob();

    await press(mainButton());

    expect(clean(drawer())).toContain("No connection. Your draft is saved; try again soon.");
    expect((input("phone") as HTMLInputElement).value).toBe("718-555-0142");
  });
});

describe("Permissions", () => {
  it("Given no job.assign, when the drawer opens, then Who gets it is hidden and only createJob is sent", async () => {
    await openDrawer({ [A]: ["job.create", "job.view_all", "customer.view"] });
    await fillJob();

    const who = drawer()?.querySelector('[data-field="who"]');
    await press(mainButton());

    expect(who).toBeNull();
    expect(api.calls.map((one) => one.route)).not.toContain("sendOffers");
    expect(asked("createJob")).toHaveLength(1);
  });

  it("Given no customer.view, when a full phone is typed, then no lookup is asked", async () => {
    await openDrawer({ [A]: ["job.create", "job.view_all"] });

    await type("phone", "7185550142");

    expect(asked("lookupCustomer")).toHaveLength(0);
  });

  it("Given businesses A and B, when the drawer opens, then it works in the first business (by id) with job.create", async () => {
    await openDrawer({ [B]: ["job.create", "job.view_all"], [A]: ["job.view_all"] });

    expect((asked("listJobTypes")[0]?.input as Input | undefined)?.query).toEqual({
      businessId: B,
    });
  });
});

// Spec: agent-os/specs/2026-12-19-0605-web-job-length (B272). Design jobs-new-job-drawer
// (212:10536): "Length 1 h | 1 h 30 min | 2 h | Other" in the Job card, under Job type and Price.
// Assumed markup: the row is `[data-field="durationMinutes"]` (the ChipGroup), each chip a
// `<button aria-pressed>`; Other opens `<input name="durationMinutes">`; its problem is
// `[data-error="durationMinutes"]`.
describe("Length chips (B272)", () => {
  const HEATER = "0193b6a0-7c00-7000-8000-0000000000e4";
  const RISER = "0193b6a0-7c00-7000-8000-0000000000e5";
  const heaterType: JobType = {
    ...drainType,
    id: HEATER,
    key: "water_heater_repair",
    name: "Water heater repair",
    durationMinutes: 90,
  };
  const riserType: JobType = {
    ...drainType,
    id: RISER,
    key: "riser",
    name: "Riser",
    durationMinutes: 45,
  };
  const lengthRow = () => drawer()?.querySelector<HTMLElement>('[data-field="durationMinutes"]');
  const lengthList = () =>
    lengthRow()?.querySelector<HTMLSelectElement>('select[name="length"]') ?? null;
  const chipNames = () => [...(lengthList()?.options ?? [])].map((one) => clean(one));
  const pickedChips = () => [...(lengthList()?.selectedOptions ?? [])].map((one) => clean(one));
  async function chooseLength(label: string) {
    await openMore();
    const list = lengthList();
    const option = [...(list?.options ?? [])].find((one) => clean(one) === label);
    if (!list || !option) throw new Error(`no length ${label}`);
    act(() => {
      list.value = option.value;
      list.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await settle();
  }

  /** Phone, address and Water heater repair: a job that may be sent. */
  async function fillHeaterJob() {
    await type("phone", "718-555-0142");
    await type("address", "412 7th Ave");
    await choose("jobTypeId", HEATER);
  }

  beforeEach(() => {
    world.jobTypes = () => ({
      ok: true,
      value: { jobTypes: [acType, drainType, heaterType, riserType] },
    });
  });

  describe("Length chips", () => {
    it("Given no job type is picked, when the drawer shows, then no Length row shows", async () => {
      await openDrawer();
      await openMore();

      const row = lengthRow();

      expect(row).toBeNull();
      expect(clean(drawer())).not.toContain("Length");
    });

    it("Given the owner picks Water heater repair (90 min), when the Job card shows, then Length shows 1 h, 1 h 30 min, 2 h, Other with 1 h 30 min picked", async () => {
      await openDrawer();

      await choose("jobTypeId", HEATER);
      await openMore();

      expect(clean(lengthRow())).toContain("Length");
      expect(chipNames()).toEqual(["1 h", "1 h 30 min", "2 h", "Other"]);
      expect(pickedChips()).toEqual(["1 h 30 min"]);
    });

    it('Given a job type of 45 minutes, when it is picked, then Length shows "45 min"', async () => {
      await openDrawer();

      await choose("jobTypeId", RISER);
      await openMore();

      expect(pickedChips()).toEqual(["45 min"]);
    });

    it("Given the owner clicked 2 h, when they pick another job type, then the length goes back to that job type's length", async () => {
      await openDrawer();
      await choose("jobTypeId", HEATER);
      await chooseLength("2 h");

      await choose("jobTypeId", DRAIN);

      expect(pickedChips()).toEqual(["1 h"]);
    });

    it("Given the owner clicked 2 h, when they press the same job type again, then no type is picked and its length goes", async () => {
      await openDrawer();
      await choose("jobTypeId", HEATER);
      await chooseLength("2 h");

      await choose("jobTypeId", HEATER);
      const none = pickedChips();
      await choose("jobTypeId", HEATER);

      expect(none).toEqual([]);
      expect(pickedChips()).toEqual(["1 h 30 min"]);
    });
  });

  describe("Other", () => {
    it("Given the owner clicks Other, when it opens, then a minutes box shows with the shown length in it", async () => {
      await openDrawer();
      await choose("jobTypeId", HEATER);

      await chooseLength("Other");

      expect((input("durationMinutes") as HTMLInputElement | null)?.value).toBe("90");
    });

    it("Given the owner types 150 in Other, when Create job is pressed, then createJob is sent with `durationMinutes` 150", async () => {
      await openDrawer();
      await fillHeaterJob();
      await chooseLength("Other");

      await type("durationMinutes", "150");
      await press(mainButton());

      expect(bodyOf("createJob")).toMatchObject({ durationMinutes: 150 });
    });

    it.each([["0"], ["2000"], ["abc"]])(
      'Given the owner types 0, 2000 or "abc" in Other (%s), when Create job is pressed, then nothing is sent and "Enter 5 to 1440 minutes." shows under Length',
      async (typed) => {
        await openDrawer();
        await fillHeaterJob();
        await chooseLength("Other");

        await type("durationMinutes", typed);
        await press(mainButton());

        expect(asked("createJob")).toHaveLength(0);
        expect(errorOf("durationMinutes")).toBe("Enter 5 to 1440 minutes.");
      },
    );

    it("Given the API answers 400 `validation_failed` with path `durationMinutes`, when the answer comes back, then its message shows under Length", async () => {
      world.create = () =>
        failed("validation_failed", [{ path: "durationMinutes", message: "Too long a job" }]);
      await openDrawer();
      await fillHeaterJob();

      await press(mainButton());

      expect(errorOf("durationMinutes")).toBe("Too long a job");
      expect(lengthRow()?.querySelector('[data-error="durationMinutes"]')).not.toBeNull();
    });
  });

  describe("Sending and the draft", () => {
    it("Given the owner did not touch Length, when Create job is pressed, then createJob is sent with the job type's length as `durationMinutes`", async () => {
      await openDrawer();
      await fillHeaterJob();

      await press(mainButton());

      expect(bodyOf("createJob")).toMatchObject({ jobTypeId: HEATER, durationMinutes: 90 });
    });

    it("Given the owner clicked 2 h, when Create job is pressed, then createJob is sent with `durationMinutes` 120", async () => {
      await openDrawer();
      await fillHeaterJob();

      await chooseLength("2 h");
      await press(mainButton());

      expect(bodyOf("createJob")).toMatchObject({ durationMinutes: 120 });
    });

    it("Given the owner clicked 2 h, when the drawer is closed and opened again, then 2 h is still picked", async () => {
      await openDrawer();
      await choose("jobTypeId", HEATER);
      await chooseLength("2 h");

      await press(buttonIn(drawer(), "Cancel"));
      await press(buttonIn(host, "New job"));

      // A picked length opens the part by itself.
      expect(pickedChips()).toEqual(["2 h"]);
    });

    it("Given a draft saved in the tab before this change (no length), when the drawer opens, then the draft loads with the job type's length", async () => {
      sessionStorage.setItem(
        `jovi.newJob.${auth.userId}.${A}`,
        JSON.stringify({
          id: "0193b6a0-7c00-7000-8000-0000000000f9",
          phone: "718-555-0142",
          customerName: "",
          email: "",
          address: "412 7th Ave",
          jobTypeId: HEATER,
          customFields: {},
          price: "",
          when: "now",
          scheduledAt: null,
          picked: null,
          who: "free",
        }),
      );

      await openDrawer();
      await openMore();
      const shown = (input("address") as HTMLInputElement | null)?.value;
      const chips = pickedChips();
      await press(mainButton());

      expect(shown).toBe("412 7th Ave");
      expect(chips).toEqual(["1 h 30 min"]);
      expect(bodyOf("createJob")).toMatchObject({ durationMinutes: 90 });
    });
  });

  describe("Permissions (display only; the API checks every call)", () => {
    it("Given someone without `job.create` in any business, when an owner page shows, then there is no New job button, so no Length chips (unchanged from B156)", () => {
      render({ [A]: ["job.view_all"] });

      const button = buttonIn(host, "New job");

      expect(button).toBeUndefined();
      expect(host.querySelector('[data-field="durationMinutes"]')).toBeNull();
    });

    it("Given businesses A and B, when the drawer sends a length, then it goes with the first business (by id) with `job.create`, as every other field (unchanged from B156)", async () => {
      await openDrawer({ [B]: ["job.create", "job.view_all"], [A]: ["job.view_all"] });
      await fillHeaterJob();

      await chooseLength("2 h");
      await press(mainButton());

      expect(bodyOf("createJob")).toMatchObject({ businessId: B, durationMinutes: 120 });
    });
  });
});

// Spec: agent-os/specs/2026-12-19-1200-web-uuidv7-ids (New job drawer)
describe("UUIDv7 job ids (B287)", () => {
  const V4 = "3b241101-e2bb-4255-8caf-4136c566a962";

  it("Given no saved draft, when the drawer opens and Create job is pressed, then `createJob` gets a job id that is a UUIDv7", async () => {
    await openDrawer();
    await fillJob();

    await press(mainButton());

    const id = String(bodyOf("createJob")?.id);
    expect(isUuidV7(id)).toBe(true);
  });

  it("Given a draft saved in the tab with a v4 job id, when the drawer opens and Create job is pressed, then `createJob` gets that same v4 id", async () => {
    sessionStorage.setItem(
      `jovi.newJob.${auth.userId}.${A}`,
      JSON.stringify({
        id: V4,
        phone: "718-555-0142",
        customerName: "",
        email: "",
        address: "412 7th Ave",
        jobTypeId: DRAIN,
        customFields: {},
        price: "",
        when: "now",
        scheduledAt: null,
        picked: null,
        who: "free",
      }),
    );
    await openDrawer();

    await press(mainButton());

    expect(bodyOf("createJob")).toMatchObject({ id: V4 });
  });

  it("Given the drawer is open, when address suggestions are asked, then the session token is not the job id", async () => {
    await openDrawer();
    await type("phone", "7185550142");

    await type("address", "5200 McK");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
    await choose("jobTypeId", DRAIN);
    await press(mainButton());

    const token = (asked("suggestAddresses")[0]?.input as Input | undefined)?.body?.sessionToken;
    const jobId = bodyOf("createJob")?.id;
    expect(typeof token).toBe("string");
    expect(isUuidV7(String(jobId))).toBe(true);
    expect(isUuidV7(String(token))).toBe(false);
    expect(token).not.toBe(jobId);
  });
});

// Spec: agent-os/specs/2026-12-22-1100-clear-reads-on-sign-out (New job draft)
describe("The draft is its writer's (B390)", () => {
  /** The page closed and opened again: a new root and new reads on the same tab storage. */
  function reopenPage() {
    act(() => root.unmount());
    client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    root = createRoot(host);
  }
  const typed = (name: string) => (input(name) as HTMLInputElement | null)?.value;

  it("Given a draft left by owner A in a tab whose session died while the page was closed, when owner B of the same business opens New job, then the form is empty", async () => {
    await openDrawer();
    await type("customerName", "Maria Lopez");
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");
    reopenPage();
    auth.userId = "user-b";

    await openDrawer();

    expect(typed("customerName")).toBe("");
    expect(typed("phone")).toBe("");
    expect(typed("address")).toBe("");
  });

  it("Given a draft saved under the old key with no person, when an owner opens New job, then the form is empty", async () => {
    await openDrawer();
    await type("address", "412 7th Ave");
    const key = Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.key(i)).find(
      (one) => one?.startsWith("jovi.newJob."),
    );
    const saved = sessionStorage.getItem(key ?? "") ?? "";
    reopenPage();
    sessionStorage.clear();
    sessionStorage.setItem(`jovi.newJob.${A}`, saved);

    await openDrawer();

    expect(saved).toContain("412 7th Ave");
    expect(typed("address")).toBe("");
  });
});

// Spec: agent-os/specs/2026-12-22-1300-web-new-job-fields (B366).
// Assumed markup: `data-field` aptNote, urgent, leadSource, notes; `<input name="aptNote">`,
// `<input type="checkbox" name="urgent">`, `<input name="notes">`; lead sources are
// `<button aria-pressed>` chips; problems are `[data-error="address"]` and `[data-error="notes"]`.
describe("Web New job gets the phone's missing fields (B366)", () => {
  const sources = () => drawer()?.querySelector<HTMLElement>('[data-field="leadSource"]') ?? null;
  const sourceChips = () => chipsIn("leadSource");
  const pickedSources = () => sourceChips().filter(isPicked).map(nameOfChip);
  const urgentBox = () =>
    drawer()?.querySelector<HTMLElement>(
      '[data-field="urgent"] [role="checkbox"], [data-field="urgent"] input',
    ) ?? null;
  const isUrgent = () =>
    urgentBox()?.getAttribute("aria-checked") === "true" ||
    (urgentBox() as HTMLInputElement | null)?.checked === true;
  const shownValue = (name: string) => input(name)?.value;

  /** A whole job with a type that has no fields of its own. */
  async function fillPlainJob() {
    await type("phone", "718-555-0142");
    await type("address", "412 7th Ave");
    await choose("jobTypeId", DRAIN);
  }

  it('Given the open part, when it opens, then "Apt or gate", Email, "Where did they find you?" (none chosen) and Urgent (off) show in that order', async () => {
    await openDrawer();

    await openMore();
    const fields = [...(drawer()?.querySelectorAll("[data-field]") ?? [])].map((one) =>
      one.getAttribute("data-field"),
    );

    expect(fields.slice(-4)).toEqual(["aptNote", "customerEmail", "leadSource", "urgent"]);
    expect(clean(drawer())).toContain("Apt or gate");
    expect(input("aptNote")?.getAttribute("placeholder")).toBe("Unit, floor, gate code");
    expect(input("customerEmail")?.getAttribute("placeholder")).toBe("For updates and receipts");
    expect(urgentBox()).not.toBeNull();
    expect(isUrgent()).toBe(false);
    expect(clean(drawer()?.querySelector('[data-field="urgent"]'))).toContain("Urgent");
    expect(clean(drawer()?.querySelector('[data-field="urgent"]'))).toContain(
      "Techs see a red Urgent tag",
    );
    expect(clean(sources())).toContain("Where did they find you?");
    expect(pickedSources()).toEqual([]);
  });

  it('Given "Where did they find you?", when it shows, then its choices are Google, Yelp, Repeat, Referral and Other; pressing one chooses only it, and pressing it again clears it', async () => {
    await openDrawer();
    await openMore();

    const choices = sourceChips().map(nameOfChip);
    await press(chipIn("leadSource", "Google"));
    await press(chipIn("leadSource", "Yelp"));
    const chosen = pickedSources();
    await press(chipIn("leadSource", "Yelp"));
    const cleared = pickedSources();

    expect(choices).toEqual(["Google", "Yelp", "Repeat", "Referral", "Other"]);
    expect(chosen).toEqual(["Yelp"]);
    expect(cleared).toEqual([]);
  });

  it('Given all four are filled, when Create job is pressed, then `createJob` gets `urgent` true, the `notes`, the `leadSource`, and `address` as "412 7th Ave, Apt 4B"', async () => {
    await openDrawer();
    await fillPlainJob();

    await type("aptNote", "Apt 4B");
    await press(urgentBox());
    await press(chipIn("leadSource", "Referral"));
    await type("notes", "Dog in the yard");
    await press(mainButton());

    expect(bodyOf("createJob")).toMatchObject({
      urgent: true,
      notes: "Dog in the yard",
      leadSource: "referral",
      address: "412 7th Ave, Apt 4B",
    });
  });

  it('Given an apt note and no address, when Create job is pressed, then no request is sent and Address shows "Required"', async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await choose("jobTypeId", DRAIN);

    await type("aptNote", "Apt 4B");
    await press(mainButton());

    expect(asked("createJob")).toHaveLength(0);
    expect(errorOf("address")).toBe("Required");
  });

  it("Given the API refuses `address` or `notes` (400 `validation_failed`), when the answer comes back, then its message shows under Address or under Note for the tech", async () => {
    world.create = () =>
      failed("validation_failed", [
        { path: "address", message: "Address too long" },
        { path: "notes", message: "Notes too long" },
      ]);
    await openDrawer();
    await fillPlainJob();
    await type("notes", "Dog in the yard");

    await press(mainButton());

    expect(errorOf("address")).toBe("Address too long");
    expect(errorOf("notes")).toBe("Notes too long");
    expect(clean(drawer()?.querySelector('[data-field="notes"] [data-error="notes"]'))).toBe(
      "Notes too long",
    );
  });

  it("Given a draft with the four fields filled, when the drawer is closed and opened again, then they show as they were", async () => {
    await openDrawer();
    await type("aptNote", "Apt 4B");
    await press(urgentBox());
    await press(chipIn("leadSource", "Yelp"));
    await type("notes", "Dog in the yard");

    await press(buttonIn(drawer(), "Cancel"));
    await press(buttonIn(host, "New job"));

    expect(shownValue("aptNote")).toBe("Apt 4B");
    expect(isUrgent()).toBe(true);
    expect(pickedSources()).toEqual(["Yelp"]);
    expect(shownValue("notes")).toBe("Dog in the yard");
  });

  it("Given a draft saved before these fields, when the drawer opens, then what was typed shows, with Urgent off and the other three empty", async () => {
    sessionStorage.setItem(
      `jovi.newJob.user-a.${A}`,
      JSON.stringify({
        id: "0193b6a0-7c00-7000-8000-0000000000f1",
        phone: "7185550142",
        customerName: "Maria Lopez",
        email: "",
        address: "412 7th Ave",
        jobTypeId: DRAIN,
        durationMinutes: null,
        customFields: {},
        price: "150",
        when: "now",
        scheduledAt: null,
        picked: null,
        who: "free",
      }),
    );

    await openDrawer();
    await openMore();

    expect(shownValue("phone")).toBe("7185550142");
    expect(shownValue("address")).toBe("412 7th Ave");
    expect(shownValue("price")).toBe("150");
    expect(shownValue("aptNote")).toBe("");
    expect(isUrgent()).toBe(false);
    expect(pickedSources()).toEqual([]);
    expect(shownValue("notes")).toBe("");
  });
});

// Spec: agent-os/specs/2026-12-25-2350-paid-features/b678.md (What people see)
describe("Address search is off (B678)", () => {
  const OFF_HINT = "Suggestions are off right now. Type the street, city and ZIP.";
  const suggest = world.suggest;
  /** The line under Address that a screen reader reads with it. */
  const line = () => {
    const id = input("address")?.getAttribute("aria-describedby");
    return id ? clean(document.getElementById(id)) : "";
  };
  const pause = async () => {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
    await settle();
  };
  const typeAndWait = async (address: string) => {
    await type("address", address);
    await pause();
  };
  const suggestions = () => drawer()?.querySelectorAll("[data-place]").length;
  async function sendJob() {
    await type("phone", "7185550142");
    await choose("jobTypeId", DRAIN);
    await press(mainButton());
  }

  beforeEach(() => {
    world.suggest = () => failed("address_search_off");
  });
  afterEach(() => {
    world.suggest = suggest;
  });

  it("Given no address searches left, when an address is typed, then the hint shows and the job saves", async () => {
    await openDrawer();

    await typeAndWait("5200 McKinney");
    const said = line();
    const listed = suggestions();
    await sendJob();

    expect(said).toBe(OFF_HINT);
    expect(listed).toBe(0);
    expect(bodyOf("createJob")).toMatchObject({ address: "5200 McKinney" });
  });

  it("Given a business with no address search, when an address is typed, then there are no suggestions and no notice, and the job saves; at the limit there is one", async () => {
    world.suggest = () => failed("feature_off");
    await openDrawer();

    await typeAndWait("5200 McKinney");
    const said = clean(drawer());
    const listed = suggestions();
    world.suggest = () => failed("address_search_off");
    await typeAndWait("5200 McKinney Ave");
    const atLimit = line();
    await sendJob();

    expect(said).not.toMatch(/suggestions|plan|limit|not available/i);
    expect(listed).toBe(0);
    expect(atLimit).toBe(OFF_HINT);
    expect(bodyOf("createJob")).toMatchObject({ address: "5200 McKinney Ave" });
  });

  it("Given a feature that is on but at its limit or paused, when its screen opens, then it is still there and says what to do", async () => {
    await openDrawer();
    const there = input("address");

    await typeAndWait("5200 McKinney");

    expect(there).not.toBeNull();
    expect((input("address") as HTMLInputElement).disabled).toBe(false);
    expect(line()).toBe(OFF_HINT);
    expect(errorOf("address")).toBe("");
  });

  it("Given the hint shows, when suggestions come again, then it is gone", async () => {
    await openDrawer();
    await typeAndWait("5200 McK");
    const before = line();

    world.suggest = suggest;
    await typeAndWait("5200 McKi");

    expect(before).toBe(OFF_HINT);
    expect(line()).toBe("");
    expect(suggestions()).toBe(2);
  });

  it("Given the hint shows, when the text gets too short, then it is gone", async () => {
    await openDrawer();
    await typeAndWait("5200 McK");
    const before = line();

    await typeAndWait("52");

    expect(before).toBe(OFF_HINT);
    expect(line()).toBe("");
  });

  it("Given the hint shows, when the person types on, then it stays until the next answer: the form does not jump", async () => {
    await openDrawer();
    await typeAndWait("5200 McK");
    const before = line();
    let answerNow: (result: Result) => void = () => undefined;
    world.suggest = () =>
      new Promise<Result>((done) => {
        answerNow = done;
      }) as unknown as Result;

    await type("address", "5200 McKi");
    const whileTyping = line();
    await pause();
    const whileAsking = line();
    answerNow(suggest());
    await settle();

    expect([before, whileTyping, whileAsking]).toEqual([OFF_HINT, OFF_HINT, OFF_HINT]);
    expect(line()).toBe("");
    expect(suggestions()).toBe(2);
  });

  // Spec: agent-os/specs/2027-01-02-0230-addresses-both-countries (B1005)
  it.each(["maps_unavailable", "rate_limited", "network_error"])(
    "Given maps are down, too many searches or no network (%s), when an address is typed, then the field says the lookup failed and the job saves",
    async (code) => {
      world.suggest = () => failed(code);
      await openDrawer();

      await typeAndWait("5200 McKinney");
      const said = line();
      await sendJob();

      expect(said).toBe("We couldn't look up addresses. Type the street, city and ZIP.");
      expect(bodyOf("createJob")).toMatchObject({ address: "5200 McKinney" });
    },
  );

  it("Given a picked address, when the field is pressed again, then it is not searched", async () => {
    world.suggest = suggest;
    await openDrawer();
    await typeAndWait("5200 McK");
    await press(drawer()?.querySelector<HTMLElement>('[data-place="place_1"]'));
    await pause();
    const before = asked("suggestAddresses").length;

    await act(async () => {
      input("address")?.blur();
      input("address")?.focus();
    });
    await pause();

    expect(before).toBe(1);
    expect(asked("suggestAddresses")).toHaveLength(1);
  });

  it("Given an answer with no address, then the field says none was found", async () => {
    world.suggest = () => ({ ok: true, value: { suggestions: [] } });
    await openDrawer();

    await typeAndWait("5200 McKinney");

    expect(line()).toBe("No address found. Check it, or keep what you typed.");
  });

  it("Given the field has its own hint or an error, when suggestions are off, then the field's own line shows", async () => {
    world.create = () =>
      failed("validation_failed", [{ path: "address", message: "Address too long" }]);
    await openDrawer();

    // A town alone: its own hint asks for the street and number.
    await typeAndWait("Dallas");
    const town = line();
    await typeAndWait("5200 McKinney");
    const off = line();
    await sendJob();

    expect(town).toBe("Add the street and number, so the tech finds it.");
    expect(off).toBe(OFF_HINT);
    expect(line()).toBe("Address too long");
  });
});
