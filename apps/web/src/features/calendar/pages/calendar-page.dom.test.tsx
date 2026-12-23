// Spec: agent-os/specs/2026-12-15-0010-web-week-view (Week view and switch, All techs filter, Open a
// day, States, Live, Permissions). The whole page with its hooks in happy-dom: what it asks the API
// as the owner presses things. No network: getApi is a fake; the signed in person is a fake.
// The view and day are page state (not the URL). The week dates follow the design's 2025 frames
// (Monday 2025-12-08); in 2026 those days fall on other weekdays.
// Also agent-os/specs/2026-12-18-2200-calendar-block-price (Day block line D1, D6).
// Assumed markup: as calendar-page.test.tsx (switch buttons "Day" / "Week", week arrows "Previous
// week" / "Next week", day heads are buttons "WED 10", the tech filter is a `<select>` whose
// options carry the tech id, blocks carry `data-job`).
import type { Calendar, CalendarJob } from "@jovi/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CalendarPage } from "..";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const A = "0193b6a0-7c00-7000-8000-00000000000a";
const B = "0193b6a0-7c00-7000-8000-00000000000b";
const DANI = "0193b6a0-7c00-7000-8000-0000000000a2";
const MIKE = "0193b6a0-7c00-7000-8000-0000000000a3";

type Query = { businessId: string; from: string; days: number };
type Answer = { ok: true; value: Calendar } | { ok: false; error: { code: string } };

const api = vi.hoisted(() => ({
  asked: [] as { businessId: string; from: string; days: number }[],
  answer: (_query: { businessId: string; from: string; days: number }): unknown => undefined,
}));
vi.mock("../../../api", () => ({
  getApi: () => ({
    call: async (_route: unknown, input: { query: Query }) => {
      api.asked.push(input.query);
      return api.answer(input.query);
    },
  }),
}));
const auth = vi.hoisted(() => ({ businesses: {} as Record<string, string[]> }));
vi.mock("../../auth", () => ({ useBusinesses: () => auth.businesses }));

let next = 0;
const job = (parts: Partial<CalendarJob> = {}): CalendarJob => {
  next += 1;
  return {
    id: `0193b6a0-7c00-7000-8000-${String(next).padStart(12, "0")}`,
    status: "accepted",
    urgent: false,
    techId: DANI,
    jobType: { name: "Car lockout", icon: "car" },
    address: "1 Main St",
    start: "2025-12-08T16:00:00.000Z",
    minutes: 60,
    quotedPriceCents: null,
    offeredTo: 0,
    customerName: null,
    lateSince: null,
    techPhone: null,
    ...parts,
  };
};

/** Answers every ask with the asked days and these jobs (the ones starting in them). */
const answerWith =
  (jobs: CalendarJob[] = []) =>
  (query: Query): Answer => {
    const end = Date.parse(`${query.from}T06:00:00Z`) + query.days * 86_400_000;
    const inside = jobs.filter((one) => {
      const at = Date.parse(one.start);
      return at >= Date.parse(`${query.from}T06:00:00Z`) && at < end;
    });
    return {
      ok: true,
      value: {
        timeZone: "America/Chicago",
        from: query.from,
        days: query.days,
        techs: [
          { id: DANI, name: "Dani" },
          { id: MIKE, name: "Mike" },
        ],
        jobs: inside,
      },
    };
  };

let host: HTMLElement;
let root: Root;

const settle = async () => {
  for (let i = 0; i < 5; i += 1) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5);
    });
  }
};

async function open(now: string) {
  vi.setSystemTime(new Date(now));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={client}>
        <CalendarPage />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const buttons = () => [...host.querySelectorAll("button")];
const button = (name: string) =>
  buttons().find(
    (one) =>
      one.textContent?.replace(/\s+/g, " ").trim() === name ||
      one.getAttribute("aria-label") === name,
  );
const head = (pattern: RegExp) =>
  buttons().find((one) => pattern.test(one.textContent?.replace(/\s+/g, " ") ?? ""));
async function press(target: HTMLElement | undefined) {
  if (!target) throw new Error("nothing to press");
  act(() => target.click());
  await settle();
}
async function pick(value: string) {
  const select = host.querySelector("select");
  if (!select) throw new Error("no tech filter");
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await settle();
}
const lastAsked = () => api.asked.at(-1);
const shown = () => host.textContent ?? "";

beforeEach(() => {
  vi.useFakeTimers();
  api.asked.length = 0;
  api.answer = answerWith();
  // Two businesses giving `job.view_all`; the page shows the first by id (A).
  auth.businesses = { [B]: ["job.view_all"], [A]: ["job.view_all"] };
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
});

// Midday in Chicago on Thursday 2025-12-11: the browser's day and the business day agree.
const THURSDAY = "2025-12-11T18:00:00Z";

describe("calendar page week view and switch", () => {
  it("Given the Day view of 2025-12-11, when the owner presses Week, then the calendar from 2025-12-08 with `days` 7 is asked", async () => {
    await open(THURSDAY);

    await press(button("Week"));

    expect(api.asked[0]).toMatchObject({ from: "2025-12-11", days: 1 });
    expect(lastAsked()).toMatchObject({ from: "2025-12-08", days: 7 });
  });

  it("Given the Week view, when the owner presses Day, then the calendar of the held day with `days` 1 is asked", async () => {
    await open(THURSDAY);
    await press(button("Week"));

    await press(button("Day"));

    expect(lastAsked()).toMatchObject({ from: "2025-12-11", days: 1 });
  });

  it("Given the Week view of 2025-12-08, when the owner presses the back or ahead arrow, then the week from 2025-12-01 or 2025-12-15 is asked", async () => {
    await open(THURSDAY);
    await press(button("Week"));

    await press(button("Previous week"));
    const back = lastAsked();
    await press(button("Next week"));
    await press(button("Next week"));

    expect(back).toMatchObject({ from: "2025-12-01", days: 7 });
    expect(lastAsked()).toMatchObject({ from: "2025-12-15", days: 7 });
  });

  it("Given the business day is 2026-12-17 in America/Chicago, when the owner presses Today in the Week view, then the week from 2026-12-14 is asked", async () => {
    await open("2026-12-17T18:00:00Z");
    await press(button("Week"));
    await press(button("Next week"));

    await press(button("Today"));

    expect(lastAsked()).toMatchObject({ from: "2026-12-14", days: 7 });
  });
});

describe("calendar page week filter", () => {
  it("Given Dani is picked, when the owner moves to the next week, then the filter still shows Dani", async () => {
    api.answer = answerWith([
      job({
        techId: DANI,
        jobType: { name: "Car lockout", icon: "car" },
        start: "2025-12-16T16:00:00.000Z",
      }),
      job({
        techId: MIKE,
        jobType: { name: "Rekey", icon: "key" },
        start: "2025-12-17T16:00:00.000Z",
      }),
    ]);
    await open(THURSDAY);
    await press(button("Week"));
    await pick(DANI);

    await press(button("Next week"));

    expect(lastAsked()).toMatchObject({ from: "2025-12-15", days: 7 });
    expect(host.querySelector("select")?.value).toBe(DANI);
    expect(shown()).toContain("Car lockout");
    expect(shown()).not.toContain("Rekey");
  });
});

describe("calendar page open a day", () => {
  it("Given the Week view of 2025-12-08, when the owner clicks the WED 10 head, then the Day view shows and the calendar of 2025-12-10 with `days` 1 is asked", async () => {
    await open(THURSDAY);
    await press(button("Week"));

    await press(head(/WED ?10/));

    expect(lastAsked()).toMatchObject({ from: "2025-12-10", days: 1 });
    expect(button("Day")?.getAttribute("aria-pressed")).toBe("true");
    expect(shown()).toContain("Wednesday, Dec 10");
  });
});

describe("calendar page week states", () => {
  it('Given the Dani filter and a week with jobs of Mike only, when the page shows, then "No jobs this week" shows', async () => {
    api.answer = answerWith([job({ techId: MIKE, start: "2025-12-09T16:00:00.000Z" })]);
    await open(THURSDAY);
    await press(button("Week"));

    await pick(DANI);

    expect(shown()).toContain("No jobs this week");
  });

  it("Given the empty week card, when the owner presses Go to this week, then the week of business today is asked", async () => {
    await open(THURSDAY);
    await press(button("Week"));
    await press(button("Next week"));

    await press(button("Go to this week"));

    expect(lastAsked()).toMatchObject({ from: "2025-12-08", days: 7 });
  });

  it("Given the calendar failed to load in the Week view, when the owner presses Try again or an arrow, then the week is asked again or the next week is asked", async () => {
    api.answer = () => ({ ok: false, error: { code: "internal" } });
    await open(THURSDAY);
    await press(button("Week"));

    const before = api.asked.length;
    await press(button("Try again"));
    const retried = api.asked.slice(before);
    await press(button("Next week"));

    expect(shown()).toContain("Couldn't load the calendar");
    expect(retried[0]).toMatchObject({ from: "2025-12-08", days: 7 });
    expect(lastAsked()).toMatchObject({ from: "2025-12-15", days: 7 });
  });
});

describe("calendar page week live", () => {
  it("Given the Week view on screen and the tab visible, when 15 s pass, then the same week is asked again", async () => {
    await open(THURSDAY);
    await press(button("Week"));
    const before = api.asked.length;

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(api.asked.length).toBeGreaterThan(before);
    expect(lastAsked()).toMatchObject({ from: "2025-12-08", days: 7 });
  });
});

describe("calendar page week permissions", () => {
  it("Given a person with `job.view_all` in two businesses, when the Week view opens, then it asks the calendar of the first business by id", async () => {
    await open(THURSDAY);

    await press(button("Week"));

    expect(lastAsked()).toEqual({ businessId: A, from: "2025-12-08", days: 7 });
  });

  it("Given the week calendar answers 403 or 404 after a week was held, when the page shows, then the held week no longer shows and the error state shows", async () => {
    api.answer = answerWith([job()]);
    await open(THURSDAY);
    await press(button("Week"));
    api.answer = () => ({ ok: false, error: { code: "permission_denied" } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });
    await settle();

    expect(shown()).toContain("Couldn't load the calendar");
    expect(shown()).not.toContain("Car lockout");
    expect(host.querySelector("select")).toBeNull();
  });

  it('Given a person with no business giving `job.view_all`, when the page shows, then "No access to the calendar" shows and nothing is asked', async () => {
    auth.businesses = { [A]: ["job.view_own"] };
    await open(THURSDAY);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(15_000);
    });

    expect(shown()).toContain("No access to the calendar");
    expect(button("Week")).toBeUndefined();
    expect(api.asked).toEqual([]);
  });
});

describe("calendar page week filter reset", () => {
  it("Given Mike is picked, when the owner moves to a week whose techs do not list Mike, then the filter goes back to All techs", async () => {
    const full = answerWith([job({ techId: DANI, start: "2025-12-16T16:00:00.000Z" })]);
    api.answer = (query) => {
      const answer = full(query);
      if (!answer.ok || query.from !== "2025-12-15") return answer;
      return { ok: true, value: { ...answer.value, techs: [{ id: DANI, name: "Dani" }] } };
    };
    await open(THURSDAY);
    await press(button("Week"));
    await pick(MIKE);

    await press(button("Next week"));

    expect(lastAsked()).toMatchObject({ from: "2025-12-15", days: 7 });
    expect(host.querySelector("select")?.value).toBe("");
    expect(shown()).toContain("Car lockout");
  });
});

/** A block's second line (its last text line), by job id. */
const blockLine = (id: string) =>
  host.querySelector(`[data-job="${id}"] > span:last-child`)?.textContent?.trim();

describe("calendar page block price", () => {
  it('Given an `accepted` Day block at "Sunset Park" quoted 12000, when the Day grid shows, then its second line reads "Sunset Park · $120"', async () => {
    const taken = job({
      status: "accepted",
      techId: MIKE,
      address: "Sunset Park",
      quotedPriceCents: 12000,
      start: "2025-12-11T16:00:00.000Z", // 10:00 in Chicago
    });
    api.answer = answerWith([taken]);

    await open(THURSDAY);

    expect(lastAsked()).toMatchObject({ from: "2025-12-11", days: 1 });
    expect(blockLine(taken.id)).toBe("Sunset Park · $120");
  });

  it('Given the Week view, when its blocks show, then their line stays "Mike · 9:30" (no price)', async () => {
    const taken = job({
      status: "accepted",
      techId: MIKE,
      address: "Sunset Park",
      quotedPriceCents: 12000,
      start: "2025-12-08T15:30:00.000Z", // Monday 9:30 in Chicago
    });
    api.answer = answerWith([taken]);
    await open(THURSDAY);

    await press(button("Week"));

    expect(lastAsked()).toMatchObject({ from: "2025-12-08", days: 7 });
    expect(blockLine(taken.id)).toBe("Mike · 9:30");
    expect(shown()).not.toContain("$120");
  });
});
