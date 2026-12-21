// B195 acceptance (Web: Business details): the Settle-up day card in the Business details drawer.
// Spec: agent-os/specs/2026-12-21-0630-settle-up-day. Design:
// design/web/new-business-logo-settle-up-day-and-close-photo-web (269:13036, 269:13232).
// The Settings page with its hooks in happy-dom. No network: getApi is a fake that answers by
// route id; the signed in person is a fake. Clock: Monday, Dec 21, 2026, 10:00 in New York.
// Assumed markup: as settings-page.dom.test.tsx, plus a card titled "Settle-up day" holding a
// `<label>` "Day" with a `<select>` (or `htmlFor` it): one `<option>` per weekday, Monday to
// Sunday, value the API weekday (0 Sunday to 6 Saturday); Friday's option text also says
// "Default". The preview line under it reads "This week closes <Ddd, Mmm d>. You still close each
// settle-up yourself."
import type { BusinessDetails } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const OWNER = ["business.manage", "team.manage", "job.view_all"] as const;
const MONDAY_10_AM = "2026-12-21T15:00:00Z";

type Input = { params?: { businessId: string }; body?: Record<string, unknown> };
type Result = { ok: true; value: unknown } | { ok: false; status?: number; error: unknown };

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

const NEXT_ON: Record<number, string> = {
  0: "2026-12-27",
  1: "2026-12-21",
  2: "2026-12-22",
  3: "2026-12-23",
  4: "2026-12-24",
  5: "2026-12-25",
  6: "2026-12-26",
};

const business = (parts: Partial<BusinessDetails> = {}): BusinessDetails => ({
  id: A,
  name: "Bright Home Services",
  phone: "+12145550106",
  address: null,
  timeZone: "America/New_York",
  googlePlace: null,
  settleUp: { weekday: 5, nextOn: "2026-12-25" },
  ...parts,
});

/** The saved business: a PATCH changes it, as the API would. */
let saved = business();

function answer(route: string, input: unknown): Result {
  if (route === "getBusinessDetails") return { ok: true, value: { business: saved } };
  if (route === "updateBusinessDetails") {
    const body = (input as Input).body ?? {};
    const { settleUpWeekday, ...rest } = body as { settleUpWeekday?: number };
    saved = {
      ...saved,
      ...(rest as Partial<BusinessDetails>),
      ...(settleUpWeekday === undefined
        ? {}
        : {
            settleUp: { weekday: settleUpWeekday, nextOn: NEXT_ON[settleUpWeekday] ?? "" },
          }),
    };
    return { ok: true, value: { business: saved } };
  }
  return { ok: false, status: 404, error: { code: "not_found", message: "not_found" } };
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
const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');
const named = (scope: ParentNode | null, name: string) =>
  [...(scope?.querySelectorAll("button, a") ?? [])].find(
    (one) => words(one) === name || one.getAttribute("aria-label") === name,
  ) as HTMLElement | undefined;
const callsOf = (route: string) =>
  api.calls.filter((call) => call.route === route).map((call) => call.input as Input);

function labelOf(name: string) {
  return [...(dialog()?.querySelectorAll("label") ?? [])].find((one) =>
    words(one).startsWith(name),
  );
}

function input(name: string): HTMLInputElement {
  const found = labelOf(name);
  const one =
    found?.querySelector("input") ??
    (found?.htmlFor ? document.getElementById(found.htmlFor) : null);
  if (!(one instanceof HTMLInputElement)) throw new Error(`no field ${name}`);
  return one;
}

/** The Day field. */
function day(): HTMLSelectElement {
  const found = labelOf("Day");
  const one =
    found?.querySelector("select") ??
    (found?.htmlFor ? document.getElementById(found.htmlFor) : null);
  if (!(one instanceof HTMLSelectElement)) throw new Error("no Day field");
  return one;
}

const dayShown = () => {
  const one = day();
  return words(one.options[one.selectedIndex]);
};

function type(field: HTMLInputElement, text: string) {
  const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
  act(() => {
    setValue?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

async function pickDay(name: string) {
  const one = day();
  const option = [...one.options].find((o) => words(o).startsWith(name));
  if (!option) throw new Error(`no ${name} in Day`);
  act(() => {
    one.value = option.value;
    one.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}

async function press(target: HTMLElement | undefined | null) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}

async function openDrawer() {
  await press(named(document, "Business details"));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(MONDAY_10_AM));
  api.calls.length = 0;
  api.answer = answer;
  saved = business();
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

describe("Settle-up day card in Business details (B195)", () => {
  it('Given the owner opens Business details, when the drawer shows, then a "Settle-up day" card reads "The day each week you square up with your techs", a "Day" field shows the saved day, and the line "This week closes Fri, Dec 25. You still close each settle-up yourself."', async () => {
    await show();

    await openDrawer();

    expect(words(dialog())).toContain("Settle-up day");
    expect(words(dialog())).toContain("The day each week you square up with your techs");
    expect(dayShown()).toMatch(/^Friday/);
    expect(words(dialog())).toContain(
      "This week closes Fri, Dec 25. You still close each settle-up yourself.",
    );
  });

  it('Given the owner opens the Day field, when the list shows, then it has Monday to Sunday with "Default" on Friday', async () => {
    await show();
    await openDrawer();

    const options = [...day().options].map((o) => ({ text: words(o), value: o.value }));

    expect(options.map((o) => o.text.replace(/\s*\(?Default\)?\s*/, ""))).toEqual([
      "Monday",
      "Tuesday",
      "Wednesday",
      "Thursday",
      "Friday",
      "Saturday",
      "Sunday",
    ]);
    expect(options.map((o) => o.value)).toEqual(["1", "2", "3", "4", "5", "6", "0"]);
    expect(options.filter((o) => o.text.includes("Default")).map((o) => o.value)).toEqual(["5"]);
  });

  it('Given the owner picks Monday, when the list closes, then the field reads "Monday" and the line reads "This week closes Mon, Dec 21. You still close each settle-up yourself." before Save', async () => {
    await show();
    await openDrawer();

    await pickDay("Monday");

    expect(dayShown()).toBe("Monday");
    expect(words(dialog())).toContain(
      "This week closes Mon, Dec 21. You still close each settle-up yourself.",
    );
    expect(callsOf("updateBusinessDetails")).toEqual([]);
  });

  it("Given the owner changed only the day, when they press Save, then one PATCH is sent with only `{ settleUpWeekday: 1 }`", async () => {
    await show();
    await openDrawer();
    await pickDay("Monday");

    await press(named(dialog(), "Save"));

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { settleUpWeekday: 1 } },
    ]);
  });

  it("Given the owner changed the name but not the day, when they press Save, then `settleUpWeekday` is not sent", async () => {
    await show();
    await openDrawer();
    expect(dayShown()).toMatch(/^Friday/);
    type(input("Business name"), "Bright Home Locks");

    await press(named(dialog(), "Save"));

    expect(callsOf("updateBusinessDetails")).toEqual([
      { params: { businessId: A }, body: { name: "Bright Home Locks" } },
    ]);
  });

  it("Given the owner picks a day and presses Cancel, when the drawer opens again, then it shows the saved day", async () => {
    await show();
    await openDrawer();
    await pickDay("Monday");

    await press(named(dialog(), "Cancel"));
    await openDrawer();

    expect(callsOf("updateBusinessDetails")).toEqual([]);
    expect(dayShown()).toMatch(/^Friday/);
    expect(words(dialog())).toContain("This week closes Fri, Dec 25.");
  });
});
