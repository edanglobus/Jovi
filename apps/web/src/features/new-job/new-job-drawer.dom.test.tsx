// Spec: agent-os/specs/2026-12-18-0900-web-new-job-drawer (Opening, F1, Address, When, Who gets
// it, States, Permissions). Design: design/web/new-job (drawer), design/web/04-new-job (address
// list). The shell with its New job button and the drawer with its hooks, in happy-dom. No
// network: getApi is a fake that answers by route id; the signed in person is a fake.
// Assumed markup: the sidebar's `<button>` "New job"; the drawer is the shared Drawer
// (`role="dialog"`); each field's wrapper carries `data-field` in screen order; inputs carry
// `name` (phone, customerName, address, price, scheduledAt, customFields.<key>); chips are
// `<button aria-pressed>`; a field's problem is `[data-error="<path>"]`; a suggestion is a
// `<button data-place="<placeId>">`.
import type { CustomerLookup, JobType } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "../shell";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const ME = "0193b6a0-7c00-7000-8000-0000000000a9";
const AC = "0193b6a0-7c00-7000-8000-0000000000e1";
const DRAIN = "0193b6a0-7c00-7000-8000-0000000000e2";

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
vi.mock("../auth", () => ({ useBusinesses: () => ({}), useUserId: () => ME }));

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
  lastAddress: "412 7th Ave, Brooklyn 11215 · Apt 4B",
  email: null,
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
  assign: (): Result => ({ ok: true, value: { job: {} } }),
};

function answer(route: string, _input: unknown): Result | Promise<Result> {
  if (route === "listJobTypes") return world.jobTypes();
  if (route === "lookupCustomer") return world.lookup();
  if (route === "suggestAddresses") return world.suggest();
  if (route === "createJob") return world.create();
  if (route === "sendOffers") return world.offers();
  if (route === "assignJob") return world.assign();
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
const drawer = () => host.querySelector<HTMLElement>('[role="dialog"]');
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

async function type(name: string, value: string) {
  const field = input(name);
  if (!field) throw new Error(`no field ${name}`);
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await settle();
}

async function openDrawer(businesses?: Record<string, readonly string[]>) {
  render(businesses);
  await press(buttonIn(host, "New job"));
}

/** A whole job: known phone, address, AC with its field. */
async function fillJob() {
  await type("phone", "(718) 555-0142");
  await type("address", "412 7th Ave");
  await press(buttonIn(drawer(), "AC service call"));
  await type("customFields.unit", "Honda Civic 2019");
}

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: false });
  vi.setSystemTime(new Date("2026-12-18T15:00:00Z"));
  api.calls = [];
  api.answer = answer;
  world.jobTypes = () => ({ ok: true, value: { jobTypes: [acType, drainType] } });
  world.lookup = () => ({ ok: true, value: { customer: null } });
  world.create = () => ({ ok: true, value: { job: {}, customer: null } });
  world.offers = () => ({ ok: true, value: { job: {}, offers: [{}] } });
  world.assign = () => ({ ok: true, value: { job: {} } });
  sessionStorage.clear();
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

  it("Given the New job button, when it is pressed, then the New job drawer opens with its fields in order", async () => {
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
      "quotedPriceCents",
      "when",
      "leadSource",
      "who",
    ]);
    for (const word of [
      "Phone",
      "Name",
      "Address",
      "Job type",
      "Price quoted",
      "When",
      "Where did they find you?",
      "Who gets it",
    ]) {
      expect(clean(drawer())).toContain(word);
    }
  });
});

describe("F1 Create a job", () => {
  it("Given phone, address or job type is empty, when Send job is pressed, then no request is sent and each empty field shows Required", async () => {
    await openDrawer();

    await press(buttonIn(drawer(), "Send job"));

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

    await press(buttonIn(drawer(), "Send job"));

    expect(errorOf("address")).toBe("Address too long");
    expect(drawer()).not.toBeNull();
  });

  it("Given the phone of a known customer, when it is typed in full, then name and last address fill in, Found shows and the address reads Last used address", async () => {
    world.lookup = () => ({ ok: true, value: { customer: maria } });
    await openDrawer();

    await type("phone", "7185550142");

    expect((input("customerName") as HTMLInputElement).value).toBe("Maria Lopez");
    expect((input("address") as HTMLInputElement).value).toBe(maria.lastAddress);
    expect(clean(drawer())).toContain("Found: Maria Lopez · 3 jobs");
    expect(clean(drawer())).toContain("Last used address");
    expect(bodyOf("lookupCustomer")).toEqual({ businessId: A, phone: "+17185550142" });
  });

  it("Given (718) 555-0142, when it is sent, then it goes as +17185550142", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));

    expect(bodyOf("createJob")).toMatchObject({ phone: "+17185550142", businessId: A });
  });

  it("Given the phone already has an open job (409 open_job_exists), when Send job is pressed, then a warning shows and Create anyway sends again with allowOpenJob and the same job id", async () => {
    let first = true;
    world.create = () => {
      if (!first) return { ok: true, value: { job: {}, customer: null } };
      first = false;
      return failed("open_job_exists");
    };
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));
    const warned = clean(drawer());
    await press(buttonIn(drawer(), "Create anyway"));

    expect(warned).toContain("already has an open job");
    expect(bodyOf("createJob", 1)).toMatchObject({
      id: bodyOf("createJob", 0)?.id,
      allowOpenJob: true,
    });
  });

  it("Given the open job warning, when the phone is changed, then the warning goes and Send job sends without allowOpenJob", async () => {
    let first = true;
    world.create = () => {
      if (!first) return { ok: true, value: { job: {}, customer: null } };
      first = false;
      return failed("open_job_exists");
    };
    await openDrawer();
    await fillJob();
    await press(buttonIn(drawer(), "Send job"));

    await type("phone", "(718) 555-0199");
    await press(buttonIn(drawer(), "Send job"));

    expect(bodyOf("createJob", 1)).toMatchObject({ phone: "+17185550199", allowOpenJob: false });
  });

  it("Given the job was created but no tech can take it, when the drawer is closed with its X, then the lists are asked again and the next drawer starts empty", async () => {
    world.offers = () => failed("no_techs");
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await openDrawer();
    await fillJob();
    await press(buttonIn(drawer(), "Send job"));

    await press(buttonIn(drawer(), "Close"));
    await press(buttonIn(host, "New job"));

    expect(invalidate).toHaveBeenCalled();
    expect((input("phone") as HTMLInputElement).value).toBe("");
  });

  it("Given job types loaded, when a type is picked, then its custom fields show; a required one left empty blocks sending", async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");

    await press(buttonIn(drawer(), "AC service call"));
    await press(buttonIn(drawer(), "Send job"));

    expect(clean(drawer())).toContain("Make, model, year");
    expect(errorOf("customFields.unit")).toBe("Required");
    expect(asked("createJob")).toHaveLength(0);
  });

  it("Given a type with a price range, when it is picked, then Usual $95–$185 shows and $150 is sent as 15000 cents", async () => {
    await openDrawer();
    await fillJob();

    await type("price", "$150");
    await press(buttonIn(drawer(), "Send job"));

    expect(clean(drawer())).not.toContain("Enter an amount");
    expect(bodyOf("createJob")).toMatchObject({ quotedPriceCents: 15000 });
  });

  it("Given a price that is not money, when Send job is pressed, then Enter an amount like 150 or 150.50. shows", async () => {
    await openDrawer();
    await fillJob();

    await type("price", "abc");
    const hint = clean(drawer());
    await press(buttonIn(drawer(), "Send job"));

    expect(hint).toContain("Usual $95–$185");
    expect(errorOf("quotedPriceCents")).toBe("Enter an amount like 150 or 150.50.");
    expect(asked("createJob")).toHaveLength(0);
  });

  it("Given a typed draft, when the drawer is closed and opened again, or the page reloads in the same tab, then the draft shows as it was", async () => {
    await openDrawer();
    await type("phone", "7185550142");
    await type("address", "412 7th Ave");

    await press(buttonIn(drawer(), "Save draft"));
    const closed = drawer();
    await press(buttonIn(host, "New job"));
    const reopened = (input("address") as HTMLInputElement).value;
    act(() => root.unmount());
    root = createRoot(host);
    await openDrawer();

    expect(closed).toBeNull();
    expect(reopened).toBe("412 7th Ave");
    expect((input("phone") as HTMLInputElement).value).toBe("7185550142");
  });

  it("Given the job was created and given out, when the answer comes back, then the draft is cleared, the drawer closes and the lists are asked again", async () => {
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));
    const closed = drawer();
    await press(buttonIn(host, "New job"));

    expect(closed).toBeNull();
    expect((input("phone") as HTMLInputElement).value).toBe("");
    expect(invalidate).toHaveBeenCalled();
  });
});

describe("Address (B82, B207)", () => {
  it("Given 3 or more typed characters, when typing pauses, then suggestions show; picking one fills the address and Send job sends its placeId", async () => {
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
    await press(buttonIn(drawer(), "Drain cleaning"));
    await press(buttonIn(drawer(), "Send job"));

    expect(shown).toBe(2);
    expect(filled).toBe("5200 McKinney Ave, Dallas, TX 75205");
    expect(bodyOf("createJob")).toMatchObject({ placeId: "place_1" });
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

    await type("address", "5200 McKinney Ave, Dallas, TX 75205 · Gate 2");
    await press(buttonIn(drawer(), "Drain cleaning"));
    await press(buttonIn(drawer(), "Send job"));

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
    await press(buttonIn(drawer(), "Drain cleaning"));
    await press(buttonIn(drawer(), "Send job"));

    expect(shown).toBe(0);
    expect(bodyOf("createJob")).toMatchObject({ address: "5200 McKinney" });
  });
});

describe("When (B81)", () => {
  it("Given Now (the default), when the job is sent, then no scheduledAt is sent", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));

    expect(bodyOf("createJob")).not.toHaveProperty("scheduledAt");
  });

  it("Given Pick date & time and a business in America/Chicago, when 2026-12-19 14:00 is picked, then scheduledAt is 2026-12-19T20:00:00.000Z", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Pick date & time"));
    await type("scheduledAt", "2026-12-19T14:00");
    await press(buttonIn(drawer(), "Send job"));

    expect(bodyOf("createJob")).toMatchObject({ scheduledAt: "2026-12-19T20:00:00.000Z" });
  });

  it("Given a picked time in the past, when Send job is pressed, then no request is sent and Pick a time later than now shows", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Pick date & time"));
    await type("scheduledAt", "2026-12-18T08:00");
    await press(buttonIn(drawer(), "Send job"));

    expect(asked("createJob")).toHaveLength(0);
    expect(errorOf("scheduledAt")).toBe("Pick a time later than now");
  });
});

describe("Who gets it (B79)", () => {
  it("Given job.assign and job.accept, when the drawer opens, then Who gets it shows Send to all (chosen) and I'll take it; without job.accept only Send to all", async () => {
    await openDrawer();
    const all = buttonIn(drawer(), "Send to all");
    const self = buttonIn(drawer(), "I'll take it");
    act(() => root.unmount());
    root = createRoot(host);
    await openDrawer({ [A]: ["job.create", "job.assign", "job.view_all"] });

    expect(all?.getAttribute("aria-pressed")).toBe("true");
    expect(self?.getAttribute("aria-pressed")).toBe("false");
    expect(buttonIn(drawer(), "Send to all")).toBeDefined();
    expect(buttonIn(drawer(), "I'll take it")).toBeUndefined();
  });

  it("Given Send to all, when Send job is pressed, then the job is created and then offered to everyone", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));

    expect(api.calls.map((one) => one.route)).toContain("sendOffers");
    expect(bodyOf("sendOffers")).toEqual({ businessId: A });
  });

  it("Given I'll take it, when Send job is pressed, then the job is created and then assigned to the signed-in person", async () => {
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "I'll take it"));
    await press(buttonIn(drawer(), "Send job"));

    expect(bodyOf("assignJob")).toEqual({ businessId: A, techId: ME, allowOverlap: false });
    expect(asked("sendOffers")).toHaveLength(0);
  });

  it("Given no tech can take it (409 no_techs), when the offer answer comes back, then the note shows with Done, and no second job is made", async () => {
    world.offers = () => failed("no_techs");
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));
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

    await press(buttonIn(drawer(), "Send job"));
    await press(buttonIn(drawer(), "Try again"));

    expect(asked("createJob")).toHaveLength(1);
    expect(asked("sendOffers")).toHaveLength(2);
    expect(drawer()).toBeNull();
  });

  it("Given I'll take it and the person has another job then (409 tech_busy), when Assign anyway is pressed, then the assign is sent again with allowOverlap", async () => {
    let first = true;
    world.assign = () => {
      if (!first) return { ok: true, value: { job: {} } };
      first = false;
      return failed("tech_busy", [{ path: "busyJobIds", message: DRAIN }]);
    };
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "I'll take it"));
    await press(buttonIn(drawer(), "Send job"));
    await press(buttonIn(drawer(), "Assign anyway"));

    expect(bodyOf("assignJob", 1)).toEqual({ businessId: A, techId: ME, allowOverlap: true });
    expect(asked("createJob")).toHaveLength(1);
  });
});

describe("States", () => {
  it("Given job types are loading, when the drawer shows, then a loading line shows instead of the chips and the rest can still be typed", async () => {
    world.jobTypes = () => new Promise<Result>(() => undefined);
    await openDrawer();

    await type("phone", "7185550142");

    expect(drawer()?.querySelector('[data-field="jobTypeId"] [role="status"]')).not.toBeNull();
    expect(buttonIn(drawer(), "AC service call")).toBeUndefined();
    expect((input("phone") as HTMLInputElement).value).toBe("7185550142");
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

    expect(buttonIn(drawer(), "AC service call")).toBeDefined();
  });

  it("Given sending fails on the network, when Send job is pressed, then the draft stays and the no connection note shows", async () => {
    world.create = () => failed("service_unavailable");
    await openDrawer();
    await fillJob();

    await press(buttonIn(drawer(), "Send job"));

    expect(clean(drawer())).toContain("No connection. Your draft is saved; try again soon.");
    expect((input("phone") as HTMLInputElement).value).toBe("(718) 555-0142");
  });
});

describe("Permissions", () => {
  it("Given no job.assign, when the drawer opens, then Who gets it is hidden, the button reads Create job and only createJob is sent", async () => {
    await openDrawer({ [A]: ["job.create", "job.view_all", "customer.view"] });
    await fillJob();

    const who = drawer()?.querySelector('[data-field="who"]');
    await press(buttonIn(drawer(), "Create job"));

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
