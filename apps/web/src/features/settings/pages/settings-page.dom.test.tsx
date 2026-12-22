// B295 acceptance (Web: Business details drawer). Spec:
// agent-os/specs/2026-12-20-2025-google-review-link. Design:
// design/web/new-job-edit-money-fixes-erase-and-setup-web/settings-business-details-google-review-link.png
// The Settings page with its hooks in happy-dom. No network: getApi is a fake that answers by
// route id; the signed in person is a fake.
// Assumed markup: `SettingsPage` from the feature door; a "Business details" button opens the
// shared Drawer (`role="dialog"`, title "Business details"); each field is a `<label>` holding its
// name and its `<input>` (or `htmlFor` it), an error sets `aria-invalid="true"`; each place is a
// radio card (`input[type="radio"]` or `role="radio"`) inside a `<label>` (or `role="radio"`
// element) holding its name and address; "Remove", "Cancel" and "Save" are buttons.
import type { BusinessDetails, GooglePlace } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = ["business.manage", "team.manage", "job.view_all"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

type Input = { params?: { businessId: string }; body?: Record<string, unknown> };
type Result =
  | { ok: true; value: unknown }
  | {
      ok: false;
      status?: number;
      error: { code: string; message: string; details?: { path: string; message: string }[] };
    };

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
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

const brightHome: GooglePlace = {
  placeId: "ChIJbright-home_1",
  name: "Bright Home Services",
  address: "1910 Greenville Ave, Dallas, TX",
};
const places: GooglePlace[] = [
  brightHome,
  {
    placeId: "ChIJbright-plumbing_2",
    name: "Bright Home Services Plumbing",
    address: "88 Oak Lawn Ave, Dallas, TX",
  },
  { placeId: "ChIJbright-3", name: "Bright Home Cleaning", address: "5 Elm St, Dallas, TX" },
  { placeId: "ChIJbright-4", name: "Bright Home Roofing", address: "7 Main St, Plano, TX" },
  { placeId: "ChIJbright-5", name: "Bright Home Glass", address: null },
];

const business = (parts: Partial<BusinessDetails> = {}): BusinessDetails => ({
  id: A,
  name: "Bright Home Services",
  phone: "+12145550106",
  address: {
    street: "1910 Greenville Ave",
    unit: null,
    city: "Dallas",
    region: "TX",
    postalCode: "75206",
    country: "US",
  },
  timeZone: "America/Chicago",
  googlePlace: null,
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  ...parts,
});

const failed = (
  code: string,
  status: number,
  details?: { path: string; message: string }[],
): Result => ({
  ok: false,
  status,
  error: { code, message: code, ...(details ? { details } : {}) },
});

/** What the fake API answers. Tests change these before pressing. */
const world = {
  details: (): Result => ({ ok: true, value: { business: business() } }),
  suggest: (_input: Input): Result => ({ ok: true, value: { suggestions: places } }),
  update: (input: Input): Result => ({
    ok: true,
    value: { business: business(input.body as Partial<BusinessDetails>) },
  }),
};

function answer(route: string, input: unknown): Result {
  if (route === "getBusinessDetails") return world.details();
  if (route === "suggestBusinessPlaces") return world.suggest(input as Input);
  if (route === "updateBusinessDetails") return world.update(input as Input);
  return failed("not_found", 404);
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
const wait = async (ms: number) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
};

async function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <SettingsPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const words = (node: Element | null | undefined) =>
  node?.textContent?.replace(/\s+/g, " ").trim() ?? "";
const shown = () => words(document.body);
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
/** Text and every field's value inside the drawer. */
const inDrawer = () =>
  [
    words(dialog()),
    ...[...(dialog()?.querySelectorAll("input") ?? [])].map((one) => one.value),
  ].join(" ");
const named = (scope: ParentNode | null, name: string) =>
  [...(scope?.querySelectorAll("button, a") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  ) as HTMLElement | undefined;
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);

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

/** The radio cards: each radio with the card text around it. */
function cards() {
  const radios = [
    ...(dialog()?.querySelectorAll<HTMLElement>('input[type="radio"], [role="radio"]') ?? []),
  ];
  return radios.map((radio) => {
    const card = radio.closest("label") ?? radio;
    const picked =
      radio instanceof HTMLInputElement
        ? radio.checked
        : radio.getAttribute("aria-checked") === "true";
    return { radio, text: words(card), picked };
  });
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

async function openDrawer() {
  await show();
  await press(named(document, "Business details"));
}

async function searchFor(text: string) {
  type(field("Find your business on Google"), text);
  await wait(300);
  await settle();
}

beforeEach(() => {
  vi.useFakeTimers();
  api.calls.length = 0;
  api.answer = answer;
  world.details = () => ({ ok: true, value: { business: business() } });
  world.suggest = () => ({ ok: true, value: { suggestions: places } });
  world.update = (input) => ({
    ok: true,
    value: { business: business(input.body as Partial<BusinessDetails>) },
  });
  auth.businesses = { [A]: OWNER };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

describe("settings page and the Business details drawer", () => {
  it('Given an owner on Settings, when the page shows, then it shows "Settings", "Your business, your team and your own account." and a Business details button', async () => {
    await show();

    expect(shown()).toContain("Settings");
    expect(shown()).toContain("Your business, your team and your own account.");
    expect(shown()).not.toContain("Coming soon");
    expect(named(document, "Business details")).toBeDefined();
  });

  it('Given the owner opens Business details, when the drawer shows, then it shows the business name, main phone and address (read only) and the Google review link card with "The review email sends customers straight to this Google page"', async () => {
    await openDrawer();

    expect(dialog()).not.toBeNull();
    expect(callsOf("getBusinessDetails")).toEqual([{ params: { businessId: A } }]);
    expect(field("Business name").value).toBe("Bright Home Services");
    expect(field("Main phone").value).toBe("(214) 555-0106");
    expect(inDrawer()).toContain("1910 Greenville Ave, Dallas, TX 75206");
    const address = [...(dialog()?.querySelectorAll("input") ?? [])].find((one) =>
      one.value.includes("1910 Greenville Ave"),
    );
    if (address) expect(address.readOnly || address.disabled).toBe(true);
    expect(inDrawer()).toContain("Google review link");
    expect(inDrawer()).toContain("The review email sends customers straight to this Google page");
  });

  it('Given the owner types at least 3 characters in "Find your business on Google", when 300 ms pass with no typing, then up to 5 places show as radio cards with name and address', async () => {
    await openDrawer();

    type(field("Find your business on Google"), "Br");
    await wait(400);
    type(field("Find your business on Google"), "Bright Home");
    await wait(250);
    const early = callsOf("suggestBusinessPlaces").length;
    await wait(60);
    await settle();

    expect(early).toBe(0);
    const asked = callsOf("suggestBusinessPlaces");
    expect(asked).toHaveLength(1);
    expect(asked[0]?.params).toEqual({ businessId: A });
    expect(asked[0]?.body?.text).toBe("Bright Home");
    expect(String(asked[0]?.body?.sessionToken)).toMatch(UUID);
    const shownCards = cards();
    expect(shownCards).toHaveLength(5);
    expect(shownCards[0]?.text).toContain("Bright Home Services");
    expect(shownCards[0]?.text).toContain("1910 Greenville Ave, Dallas, TX");
    expect(shownCards[1]?.text).toContain("88 Oak Lawn Ave, Dallas, TX");
  });

  it("Given the owner picks a place and presses Save, when the save works, then one PATCH sends only the changed fields with googlePlace and the drawer closes", async () => {
    await openDrawer();
    await searchFor("Bright Home Services Dallas");

    await press(cards()[1]?.radio);
    await press(named(dialog(), "Save"));

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { googlePlace: places[1] } },
    ]);
    expect(dialog()).toBeNull();
  });

  it("Given a saved Google place, when the drawer opens, then the saved place shows picked with its name and address", async () => {
    world.details = () => ({
      ok: true,
      value: { business: business({ googlePlace: brightHome }) },
    });

    await openDrawer();

    const picked = cards().filter((card) => card.picked);
    expect(picked).toHaveLength(1);
    expect(picked[0]?.text).toContain("Bright Home Services");
    expect(picked[0]?.text).toContain("1910 Greenville Ave, Dallas, TX");
    expect(callsOf("suggestBusinessPlaces")).toEqual([]);
  });

  it("Given a saved Google place, when the owner presses Remove and Save, then the PATCH sends googlePlace null", async () => {
    world.details = () => ({
      ok: true,
      value: { business: business({ googlePlace: brightHome }) },
    });
    await openDrawer();

    await press(named(dialog(), "Remove"));
    await press(named(dialog(), "Save"));

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { googlePlace: null } },
    ]);
  });

  it('Given the drawer, when it shows, then the info line reads "No star page first. A Yelp link comes later."', async () => {
    await openDrawer();

    expect(inDrawer()).toContain("No star page first. A Yelp link comes later.");
  });

  it("Given shown places or a search error, when the owner deletes back below 3 characters, then the old cards and the error go away and nothing new is asked", async () => {
    await openDrawer();
    await searchFor("Bright Home");
    const before = cards().length;

    await searchFor("Br");
    const afterCards = cards().length;

    world.suggest = () => failed("maps_unavailable", 503);
    await searchFor("Bright Home Locks");
    const failedText = inDrawer();
    await searchFor("Br");

    expect(before).toBe(5);
    expect(afterCards).toBe(0);
    expect(failedText).toMatch(/not available now/i);
    expect(inDrawer()).not.toMatch(/not available now/i);
    expect(callsOf("suggestBusinessPlaces")).toHaveLength(2);
  });

  it("Given the search answers 503 maps_unavailable, when the drawer shows, then it says the search is not available now and the rest of the form still saves", async () => {
    world.suggest = () => failed("maps_unavailable", 503);
    await openDrawer();
    await searchFor("Bright Home");

    const said = inDrawer();
    type(field("Business name"), "Bright Home Locks");
    await press(named(dialog(), "Save"));

    expect(said).toMatch(/not available now/i);
    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { name: "Bright Home Locks" } },
    ]);
    expect(dialog()).toBeNull();
  });

  it("Given the save answers 400 validation_failed, when the drawer shows, then the field's error shows and the drawer stays open", async () => {
    world.update = () =>
      failed("validation_failed", 400, [{ path: "name", message: "Use 1 to 80 characters" }]);
    await openDrawer();

    type(field("Business name"), "Bright Home Locks");
    await press(named(dialog(), "Save"));

    expect(callsOf("updateBusinessDetails")).toHaveLength(1);
    expect(dialog()).not.toBeNull();
    expect(field("Business name").getAttribute("aria-invalid")).toBe("true");
  });

  it("Given the owner presses Cancel, when the drawer closes, then nothing is sent", async () => {
    await openDrawer();
    type(field("Business name"), "Bright Home Locks");
    await searchFor("Bright Home");
    await press(cards()[0]?.radio);

    await press(named(dialog(), "Cancel"));

    expect(dialog()).toBeNull();
    expect(callsOf("updateBusinessDetails")).toEqual([]);
  });
});

// Spec: agent-os/specs/2026-12-22-2300-delete-account-screens (Find it). Every line above still
// holds: Business details works as before.
describe("settings tabs (B324)", () => {
  /** A tab by its name: a link or a `role="tab"`. */
  const tab = (name: string) =>
    [...document.querySelectorAll<HTMLElement>('a, [role="tab"]')].find(
      (one) => words(one) === name,
    );
  const isPicked = (one: HTMLElement | undefined) =>
    one?.getAttribute("aria-current") === "page" || one?.getAttribute("aria-selected") === "true";

  it("Given `/settings`, when it opens, then the Business tab is picked and Business details works as before", async () => {
    await openDrawer();

    expect(isPicked(tab("Business"))).toBe(true);
    expect(isPicked(tab("My account"))).toBe(false);
    expect(tab("My account")?.getAttribute("href")).toBe("/settings/account");
    expect(field("Business name").value).toBe("Bright Home Services");
  });
});
